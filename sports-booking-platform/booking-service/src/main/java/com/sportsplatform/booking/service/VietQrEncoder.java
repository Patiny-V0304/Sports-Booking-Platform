package com.sportsplatform.booking.service;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

/** NAPAS247 transfer-to-account EMV payload; rendering uses the frontend's existing QR library. */
public final class VietQrEncoder {
    private VietQrEncoder() {}
    private static String field(String tag, String value) {
        int length = value.getBytes(StandardCharsets.US_ASCII).length;
        if (length > 99) throw new IllegalArgumentException("Trường VietQR quá dài");
        return tag + String.format(java.util.Locale.ROOT, "%02d", length) + value;
    }
    public static String encode(String bankBin, String account, BigDecimal amount, String reference) {
        if (bankBin == null || !bankBin.matches("[0-9]{6}") || account == null || !account.matches("[0-9]{6,19}")
                || reference == null || !reference.matches("[A-Z0-9 ]{1,25}") || amount == null || amount.signum() <= 0)
            throw new IllegalArgumentException("Thông tin tạo VietQR không hợp lệ");
        String beneficiary = field("00", bankBin) + field("01", account);
        String merchant = field("00", "A000000727") + field("01", beneficiary) + field("02", "QRIBFTTA");
        String payload = field("00", "01") + field("01", "12") + field("38", merchant) + field("53", "704")
                + field("54", amount.toBigIntegerExact().toString()) + field("58", "VN") + field("62", field("08", reference)) + "6304";
        int crc = 0xffff;
        for (byte value : payload.getBytes(StandardCharsets.US_ASCII)) {
            crc ^= (value & 0xff) << 8;
            for (int bit = 0; bit < 8; bit++) crc = ((crc & 0x8000) != 0 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
        }
        return payload + String.format(java.util.Locale.ROOT, "%04X", crc);
    }
}
