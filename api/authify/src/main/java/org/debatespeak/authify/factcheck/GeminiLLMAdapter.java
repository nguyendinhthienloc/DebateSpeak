package org.debatespeak.authify.factcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpRequest;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

/** Google Gemini generateContent in JSON mode (LLM_PROVIDER=gemini). */
public class GeminiLLMAdapter implements LLMAdapter {
    private final String apiKey;
    private final String model;
    private final String baseUrl;
    private final ObjectMapper mapper;

    public GeminiLLMAdapter(String apiKey, String model, String baseUrl, ObjectMapper mapper) {
        this.apiKey = apiKey;
        this.model = model;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.mapper = mapper;
    }

    @Override
    public String completeJson(String prompt) {
        String body = mapper.writeValueAsString(Map.of(
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0, "responseMimeType", "application/json")
        ));
        URI uri = URI.create(baseUrl + "/models/" + URLEncoder.encode(model, StandardCharsets.UTF_8) + ":generateContent");
        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Http.TIMEOUT)
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        String text = Http.send(request, "Gemini");
        try {
            Response response = mapper.readValue(text, Response.class);
            return response.candidates().get(0).content().parts().get(0).text();
        } catch (RuntimeException e) {
            throw new ProviderException("Gemini response was unreadable", e);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Response(List<Candidate> candidates) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Candidate(Content content) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Content(List<Part> parts) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Part(String text) { }
}
