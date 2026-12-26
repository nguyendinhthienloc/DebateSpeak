package org.debatespeak.authify;

import java.net.URI;
import java.net.http.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.repository.UserRepository;
import org.debatespeak.authify.service.EmailService;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties={
        "server.address=127.0.0.1",
        "spring.datasource.url=jdbc:h2:mem:limits;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "JWT_SECRET=account-limit-test-secret-at-least-32-bytes"})
class AccountLimitTests {
    static final String OLD = "old password 12345";
    static final String NEW = "new password 12345";

    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired ObjectMapper mapper;
    @MockitoBean EmailService mail;
    @Value("${local.server.port}") int port;
    final HttpClient http = HttpClient.newHttpClient();
    String email;

    @BeforeEach void start() {
        var user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(user.getId() + "@example.test");
        user.setPasswordHash(encoder.encode(OLD));
        user.setDisplayName("Learner");
        user.setCefrLevel("B1");
        user.setRole("LEARNER");
        user.setEmailVerified(false);
        user.setCreatedAt(Instant.now());
        users.save(user);
        email = user.getEmail();
    }

    HttpResponse<String> post(String path, Map<String, ?> body) {
        try {
            return http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/auth/" + path))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))).build(),
                    HttpResponse.BodyHandlers.ofString());
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    int login(String who, String password) { return post("login", Map.of("email", who, "password", password)).statusCode(); }
    int forgot(String who) { return post("forgot-password", Map.of("email", who)).statusCode(); }
    int reset(String who, String code, String password) {
        return post("reset-password", Map.of("email", who, "code", code, "password", password)).statusCode();
    }

    /** Asks for a code and returns the one that was mailed last. */
    String requestReset(String who) {
        assertThat(forgot(who)).isEqualTo(202);
        var code = ArgumentCaptor.forClass(String.class);
        verify(mail, atLeastOnce()).sendPasswordResetCode(eq(who), code.capture());
        return code.getValue();
    }

    static String wrong(String code) { return code.equals("000000") ? "111111" : "000000"; }

    @Test void fiveWrongCodesEndTheCode() {
        String code = requestReset(email);
        for (int i = 0; i < 5; i++) assertThat(reset(email, wrong(code), NEW)).isEqualTo(400);
        assertThat(reset(email, code, NEW)).isEqualTo(400);
        assertThat(login(email, OLD)).isEqualTo(200);
    }

    @Test void fourWrongCodesLeaveTheCodeUsable() {
        String code = requestReset(email);
        for (int i = 0; i < 4; i++) assertThat(reset(email, wrong(code), NEW)).isEqualTo(400);
        assertThat(reset(email, code, NEW)).isEqualTo(200);
        assertThat(login(email, NEW)).isEqualTo(200);
    }

    @Test void guessesAtTheSameMomentAreAllCounted() throws Exception {
        String code = requestReset(email);
        var pool = Executors.newFixedThreadPool(5);
        try {
            var guesses = new ArrayList<Callable<Integer>>();
            for (int i = 0; i < 5; i++) guesses.add(() -> reset(email, wrong(code), NEW));
            for (var guess : pool.invokeAll(guesses)) assertThat(guess.get()).isEqualTo(400);
        } finally {
            pool.shutdown();
        }
        assertThat(reset(email, code, NEW)).isEqualTo(400);
    }

    @Test void wrongVerificationCodesAreCountedToo() {
        assertThat(post("resend-verification", Map.of("email", email)).statusCode()).isEqualTo(202);
        var sent = ArgumentCaptor.forClass(String.class);
        verify(mail).sendVerificationCode(eq(email), sent.capture());
        String code = sent.getValue();
        for (int i = 0; i < 5; i++)
            assertThat(post("verify-email", Map.of("email", email, "code", wrong(code))).statusCode()).isEqualTo(400);
        assertThat(post("verify-email", Map.of("email", email, "code", code)).statusCode()).isEqualTo(400);
    }

    @Test void onlyTheNewestCodeWorks() {
        String first = requestReset(email), second = requestReset(email);
        Assumptions.assumeFalse(first.equals(second));
        assertThat(reset(email, first, NEW)).isEqualTo(400);
        assertThat(reset(email, second, NEW)).isEqualTo(200);
        assertThat(reset(email, first, OLD)).isEqualTo(400);
    }

    @Test void theSixthCodeRequestInAnHourIsRefusedForAnyEmail() {
        for (String who : List.of(email, UUID.randomUUID() + "@example.test")) {
            for (int i = 0; i < 5; i++) assertThat(forgot(who)).isEqualTo(202);
            assertThat(forgot(who)).isEqualTo(429);
        }
        verify(mail, times(5)).sendPasswordResetCode(eq(email), anyString());
    }

    @Test void tenWrongPasswordsBlockSignIn() {
        for (int i = 0; i < 10; i++) assertThat(login(email, "wrong password 1")).isEqualTo(401);
        var refused = post("login", Map.of("email", email, "password", OLD));
        assertThat(refused.statusCode()).isEqualTo(429);
        assertThat(refused.body()).contains("slow_down");
    }

    @Test void aNewPasswordEndsTheSignInWait() {
        for (int i = 0; i < 10; i++) assertThat(login(email, "wrong password 1")).isEqualTo(401);
        assertThat(login(email, OLD)).isEqualTo(429);
        assertThat(reset(email, requestReset(email), NEW)).isEqualTo(200);
        assertThat(login(email, NEW)).isEqualTo(200);
    }

    @Test void aGoodSignInStartsTheCountAgain() {
        for (int i = 0; i < 9; i++) assertThat(login(email, "wrong password 1")).isEqualTo(401);
        assertThat(login(email, OLD)).isEqualTo(200);
        for (int i = 0; i < 9; i++) assertThat(login(email, "wrong password 1")).isEqualTo(401);
        assertThat(login(email, OLD)).isEqualTo(200);
    }
}
