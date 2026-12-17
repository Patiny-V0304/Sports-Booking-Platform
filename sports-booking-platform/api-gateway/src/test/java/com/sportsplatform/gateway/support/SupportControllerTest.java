package com.sportsplatform.gateway.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.*;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "app.support.api-key=", "app.support.gemini-key=", "app.support.gemini-key-file="})
class SupportControllerTest {
    @Autowired WebTestClient gateway;
    private static final String PATH = "/api/v1/support/chat";

    @Test void guestsCanAskWithoutCredentialsAndNoKeyUsesLocalGuidance() {
        gateway.post().uri(PATH).header(HttpHeaders.ORIGIN, "http://localhost:5173").contentType(MediaType.APPLICATION_JSON)
                .bodyValue(new SupportController.Question("Đặt sân thế nào?", null)).exchange()
                .expectStatus().isOk().expectBody().jsonPath("$.status").isEqualTo(200)
                .jsonPath("$.data").doesNotExist();
        for (String invalid : new String[]{"  ", "x".repeat(501)}) {
            gateway.post().uri(PATH).contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(new SupportController.Question(invalid, null)).exchange()
                    .expectStatus().isBadRequest();
        }
    }

    @Test void boundedRequestBudgetResetsEachMinute() {
        var controller = new SupportController(null);
        for (int i = 0; i < 10; i++) assertThat(controller.allow("visitor", 1)).isTrue();
        assertThat(controller.allow("visitor", 1)).isFalse();
        for (int i = 0; i < 50; i++) assertThat(controller.allow("guest" + i, 1)).isTrue();
        assertThat(controller.allow("new", 1)).isFalse();
        assertThat(controller.allow("visitor", 2)).isTrue();
    }

    @Test void geminiUsesOnlyItsOwnHeaderAndRejectsPartialResponses(@org.junit.jupiter.api.io.TempDir java.nio.file.Path dir) throws Exception {
        var keyFile = java.nio.file.Files.writeString(dir.resolve("gemini.key"), "test-credential\n");
        var calls = new AtomicInteger();
        var builder = WebClient.builder().exchangeFunction(request -> {
            assertThat(request.url().toString()).isEqualTo("https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
            assertThat(request.headers().getFirst("x-goog-api-key")).isEqualTo("test-credential");
            assertThat(request.headers().getFirst(HttpHeaders.AUTHORIZATION)).isNull();
            var response = """
                    {"candidates":[{"finishReason":"%s","content":{"parts":[{"text":"{\\"topic\\":\\"CANCEL\\"}"}]}}]}
                    """.formatted(calls.incrementAndGet() == 1 ? "STOP" : "MAX_TOKENS");
            return Mono.just(ClientResponse.create(HttpStatus.OK).header(HttpHeaders.CONTENT_TYPE, "application/json")
                    .body(response).build());
        });
        var ai = new SupportAi(builder, new ObjectMapper(), "other-key", "other-model", "", keyFile.toString(), "test-model");
        var question = new SupportController.Question("Hủy sân có được hoàn cọc?", null);
        assertThat(ai.interpret(question).block().topic()).isEqualTo(SupportAi.Topic.CANCEL);
        assertThat(ai.interpret(question).block()).isNull();
        assertThat(ai.interpret(new SupportController.Question("AQ." + "x".repeat(45), null)).block()).isNull();
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test void onlyValidatedIntentIsReturnedAndPrivateMessagesStayLocal() throws Exception {
        AtomicInteger calls = new AtomicInteger();
        var builder = WebClient.builder().exchangeFunction(request -> {
            assertThat(request.url().toString()).isEqualTo("https://api.openai.com/v1/responses");
            assertThat(request.headers().getFirst("Authorization")).isEqualTo("Bearer test-key");
            var text = switch (calls.incrementAndGet()) {
                case 1 -> """
                        {"status":"completed","output":[{"type":"message","content":[
                         {"type":"output_text","text":"{\\"topic\\":\\"SEARCH\\",\\"sport\\":\\"BADMINTON\\",\\"time\\":\\"18:30\\",\\"maxPrice\\":150000}"}]}]}
                        """;
                case 2 -> """
                        {"status":"completed","output":[{"type":"message","content":[
                         {"type":"output_text","text":"{\\"topic\\":\\"INVALID\\"}"}]}]}
                        """;
                default -> "invalid";
            };
            return Mono.just(ClientResponse.create(calls.get() > 2 ? HttpStatus.BAD_GATEWAY : HttpStatus.OK)
                    .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE).body(text).build());
        });
        var ai = new SupportAi(builder, new ObjectMapper(), "test-key", "test-model", "", "", "");
        var question = new SupportController.Question("Cầu lông từ 18h30 dưới 150k", null);
        var intent = ai.interpret(question).block(Duration.ofSeconds(3));
        assertThat(intent).isEqualTo(new SupportAi.Intent(SupportAi.Topic.SEARCH, SupportAi.Sport.BADMINTON,
                null, null, "18:30", 150000));
        assertThat(ai.interpret(question).block()).isNull();
        assertThat(ai.interpret(question).block()).isNull();
        for (String message : new String[]{"090 123 4567", "abc@example.test", "token=private", "OTP 123456"}) {
            assertThat(ai.interpret(new SupportController.Question(message, null)).block()).isNull();
        }
        assertThat(calls.get()).isEqualTo(3);
    }
}
