package org.debatespeak.authify.factcheck;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpRequest;
import java.util.List;
import java.util.Map;

/** Tavily web search (SEARCH_PROVIDER=tavily). */
public class TavilySearchAdapter implements SearchAdapter {
    private static final URI ENDPOINT = URI.create("https://api.tavily.com/search");

    private final String apiKey;
    private final ObjectMapper mapper;

    public TavilySearchAdapter(String apiKey, ObjectMapper mapper) {
        this.apiKey = apiKey;
        this.mapper = mapper;
    }

    @Override
    public List<SearchResult> search(String query, int maxResults) {
        String body = mapper.writeValueAsString(Map.of(
                "query", query,
                "max_results", maxResults,
                "search_depth", "basic"
        ));
        HttpRequest request = HttpRequest.newBuilder(ENDPOINT)
                .timeout(Http.TIMEOUT)
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build();
        String text = Http.send(request, "Tavily");
        try {
            Response response = mapper.readValue(text, Response.class);
            if (response.results() == null) {
                return List.of();
            }
            return response.results().stream()
                    .map(r -> new SearchResult(r.title(), r.url(), r.content()))
                    .toList();
        } catch (RuntimeException e) {
            throw new ProviderException("Tavily response was unreadable", e);
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Response(List<Result> results) { }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Result(String title, String url, String content) { }
}
