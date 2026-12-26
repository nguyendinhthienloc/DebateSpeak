package org.debatespeak.authify;

import org.debatespeak.authify.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTests {
    static final String KEY = "a-test-signing-key-of-32-bytes-or-more";

    /** Starts only this service, with the settings given and nothing from this computer. */
    static void start(Map<String, Object> settings) {
        try (var context = new AnnotationConfigApplicationContext()) {
            var sources = context.getEnvironment().getPropertySources();
            sources.remove("systemEnvironment");
            sources.remove("systemProperties");
            sources.addFirst(new MapPropertySource("test", settings));
            context.register(JwtService.class);
            context.refresh();
        }
    }

    @Test void aMissingSecretStopsTheStart() {
        assertThatThrownBy(() -> start(Map.of())).hasRootCauseInstanceOf(IllegalStateException.class)
                .rootCause().hasMessageContaining("JWT_SECRET");
    }

    @Test void aShortSecretStopsTheStart() {
        assertThatThrownBy(() -> new JwtService("x".repeat(31), 900))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("JWT_SECRET");
    }

    @Test void eitherNameOfTheSecretWorks() {
        assertThatCode(() -> start(Map.of("JWT_SECRET", KEY))).doesNotThrowAnyException();
        assertThatCode(() -> start(Map.of("APP_JWT_SECRET", KEY))).doesNotThrowAnyException();
    }
}
