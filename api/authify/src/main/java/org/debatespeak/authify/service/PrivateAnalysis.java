package org.debatespeak.authify.service;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import org.debatespeak.authify.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
public class PrivateAnalysis {
    private final String base;
    private final String token;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();

    public PrivateAnalysis(@Value("${app.analysis-url:}") String base,
            @Value("${app.analysis-token:}") String token, ObjectMapper json) {
        this.base = base.trim().replaceAll("/+$", "");
        this.token = token.trim();
        this.json = json;
    }

    public boolean enabled() { return !base.isEmpty() && !token.isEmpty(); }

    private HttpResponse<String> request(UUID job, String suffix, String method) {
        if (!enabled()) throw unavailable();
        var req = HttpRequest.newBuilder(URI.create(base + "/internal/analysis/" + job + suffix))
                .timeout(Duration.ofSeconds(4)).header("Authorization", "Bearer " + token)
                .method(method, HttpRequest.BodyPublishers.noBody()).build();
        try {
            return http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (java.io.IOException ex) {
            throw unavailable();
        }
    }

    private ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "analysis_offline", "Analysis service unavailable");
    }

    public void delete(UUID job) {
        int code = request(job, "", "DELETE").statusCode();
        if (code != 204 && code != 404 && code != 410) throw unavailable();
    }

    /** False when the service has no such job, because it was never sent or has expired. */
    public boolean retry(UUID job) {
        int code = request(job, "/retry", "POST").statusCode();
        if (code == 404 || code == 410) return false;
        if (code == 409) throw new ApiException(HttpStatus.CONFLICT, "retry_denied", "Retry unavailable");
        if (code != 202) throw unavailable();
        return true;
    }

    @SuppressWarnings("unchecked")
    public Map<String,Object> feedback(UUID job, UUID viewer) {
        var response = request(job, "/feedback?viewer_id=" + viewer, "GET");
        if (response.statusCode() == 404 || response.statusCode() == 410) return Map.of();
        if (response.statusCode() != 200) throw unavailable();
        Map<String,Object> result = json.readValue(response.body(), LinkedHashMap.class);
        if (Boolean.TRUE.equals(result.get("demo"))) return Map.of();
        result.keySet().retainAll(Set.of("motion","can_retry","summary","language","argument","evidence","practice"));
        for (String part : List.of("summary","language","argument","evidence","practice")) {
            if (!(result.get(part) instanceof Map<?,?> data) || !Set.of("PROCESSING","READY","UNAVAILABLE").contains(data.get("status")))
                throw unavailable();
        }
        return result;
    }
}
