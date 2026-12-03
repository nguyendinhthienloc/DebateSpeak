package org.debatespeak.authify.factcheck;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

import java.util.Locale;

/**
 * Picks the adapters from the environment. Empty or "fake" selects the offline fake.
 * A real provider without a key, or an unknown name, selects an adapter that always fails,
 * so the endpoint answers 503 instead of silently using the fake.
 */
@Configuration
public class FactCheckConfig {
    static final String DEFAULT_MODEL = "gemini-2.5-flash";
    static final String DEFAULT_GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta";

    @Bean
    public SearchAdapter searchAdapter(
            @Value("${app.search.provider:}") String provider,
            @Value("${app.search.api-key:}") String apiKey,
            ObjectMapper mapper
    ) {
        return search(provider, apiKey, mapper);
    }

    @Bean
    public LLMAdapter llmAdapter(
            @Value("${app.llm.provider:}") String provider,
            @Value("${app.llm.api-key:}") String apiKey,
            @Value("${app.llm.model:}") String model,
            @Value("${app.llm.base-url:}") String baseUrl,
            ObjectMapper mapper
    ) {
        return llm(provider, apiKey, model, baseUrl, mapper);
    }

    static SearchAdapter search(String provider, String apiKey, ObjectMapper mapper) {
        String name = normalize(provider);
        if (name.isEmpty() || name.equals("fake")) {
            return new FakeSearchAdapter();
        }
        if (name.equals("tavily") && !blank(apiKey)) {
            return new TavilySearchAdapter(apiKey.strip(), mapper);
        }
        String reason = name.equals("tavily") ? "SEARCH_API_KEY is empty" : "unknown SEARCH_PROVIDER " + name;
        return (query, max) -> {
            throw new ProviderException(reason);
        };
    }

    static LLMAdapter llm(String provider, String apiKey, String model, String baseUrl, ObjectMapper mapper) {
        String name = normalize(provider);
        if (name.isEmpty() || name.equals("fake")) {
            return new FakeLLMAdapter(mapper);
        }
        if (name.equals("gemini") && !blank(apiKey)) {
            return new GeminiLLMAdapter(
                    apiKey.strip(),
                    blank(model) ? DEFAULT_MODEL : model.strip(),
                    blank(baseUrl) ? DEFAULT_GEMINI_URL : baseUrl.strip(),
                    mapper
            );
        }
        String reason = name.equals("gemini") ? "LLM_API_KEY is empty" : "unknown LLM_PROVIDER " + name;
        return prompt -> {
            throw new ProviderException(reason);
        };
    }

    private static String normalize(String value) {
        return value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }
}
