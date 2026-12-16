package com.sportsplatform.booking.service;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.assertj.core.api.Assertions.*;

class VietQrEncoderTest {
    @Test void includesExactReceivingAccountAmountAndReference() {
        String qr = VietQrEncoder.encode("970423", "01234567890", new BigDecimal("40000"), "SN123COC");
        assertThat(qr).startsWith("000201010212").contains("0010A000000727", "0006970423", "011101234567890", "0208QRIBFTTA", "5303704", "540540000", "5802VN", "0808SN123COC");
        assertThat(qr).isEqualTo("00020101021238550010A000000727012500069704230111012345678900208QRIBFTTA53037045405400005802VN62120808SN123COC63049E5A");
    }
    @Test void rejectsInvalidBankReferenceAndFractionalMoney() {
        assertThatThrownBy(() -> VietQrEncoder.encode("TPB", "01234567890", new BigDecimal("40000"), "SN123")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> VietQrEncoder.encode("970423", "01234567890", new BigDecimal("40000.5"), "SN123")).isInstanceOf(ArithmeticException.class);
        assertThatThrownBy(() -> VietQrEncoder.encode("970423", "01234567890", BigDecimal.ZERO, "SN123")).isInstanceOf(IllegalArgumentException.class);
    }
}
