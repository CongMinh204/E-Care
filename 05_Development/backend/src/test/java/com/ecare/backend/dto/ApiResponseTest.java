package com.ecare.backend.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ApiResponseTest {

    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void wrapsNestedPayloadWithoutErrorFields() {
        JsonNode json = json(ApiResponse.<Map<String, Object>>builder()
                .success(true)
                .message("Request successful")
                .payload(Map.of("patient", Map.of("patientId", 7)))
                .build());

        assertThat(json.size()).isEqualTo(3);
        assertThat(json.get("success").booleanValue()).isTrue();
        assertThat(json.get("message").stringValue()).isEqualTo("Request successful");
        assertThat(json.at("/payload/patient/patientId").intValue()).isEqualTo(7);
    }

    @ParameterizedTest
    @MethodSource("nonNullPayloads")
    void preservesEmptyAndFalsyPayloads(Object payload) {
        JsonNode json = json(ApiResponse.builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());

        assertThat(json.get("payload")).isEqualTo(mapper.valueToTree(payload));
        assertThat(json.size()).isEqualTo(3);
    }

    static List<Object> nonNullPayloads() {
        return List.of(List.of(), false, 0);
    }

    @Test
    void omitsNullPayloadAndValidationFieldsFromFailure() {
        JsonNode json = json(ApiResponse.failure("NOT_FOUND", "Requested resource was not found"));

        assertThat(json.size()).isEqualTo(3);
        assertThat(json.get("success").booleanValue()).isFalse();
        assertThat(json.get("code").stringValue()).isEqualTo("NOT_FOUND");
        assertThat(json.get("message").stringValue()).isEqualTo("Requested resource was not found");
    }

    @Test
    void includesFieldErrorsAndEscapesMessagesAsValidJson() {
        String message = "Invalid \"title\"\nTry again\\later";
        JsonNode json = json(ApiResponse.failure("VALIDATION_ERROR", message,
                Map.of("title", "must not contain \"quotes\"")));

        assertThat(json.size()).isEqualTo(4);
        assertThat(json.get("message").stringValue()).isEqualTo(message);
        assertThat(json.at("/fieldErrors/title").stringValue()).isEqualTo("must not contain \"quotes\"");
        assertThat(json.has("payload")).isFalse();
    }

    private JsonNode json(Object response) {
        return mapper.readTree(mapper.writeValueAsString(response));
    }
}
