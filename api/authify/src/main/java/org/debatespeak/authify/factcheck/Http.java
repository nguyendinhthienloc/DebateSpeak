package org.debatespeak.authify.factcheck;

import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Shared HTTP call for the real providers. Errors never include the request, so keys are never logged. */
final class Http {
    static final Duration TIMEOUT = Duration.ofSeconds(15);

    private Http() { }

    /** Created on first use, so startup and the offline fake never open a socket. */
    private static final class Holder {
        static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    }

    static String send(HttpRequest request, String provider) {
        try {
            HttpResponse<String> response = Holder.CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() / 100 != 2) {
                throw new ProviderException(provider + " returned HTTP " + response.statusCode());
            }
            return response.body();
        } catch (IOException e) {
            throw new ProviderException(provider + " request failed: " + e.getClass().getSimpleName(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(provider + " request interrupted", e);
        }
    }
}
