package org.debatespeak.authify;

import java.net.URI;
import java.net.http.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

import jakarta.persistence.EntityManagerFactory;
import org.debatespeak.authify.dto.*;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.repository.UserRepository;
import org.debatespeak.authify.service.*;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.jpa.EntityManagerHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.*;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.*;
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
    @Autowired AuthService auth;
    @Autowired JwtService jwt;
    @Autowired EntityManagerFactory factory;
    @Autowired PlatformTransactionManager transactions;
    @Autowired ObjectMapper mapper;
    @MockitoBean EmailService mail;
    @Value("${local.server.port}") int port;
    final HttpClient http = HttpClient.newHttpClient();
    String email;
    UUID id;

    @BeforeEach void start() {
        email = learner().getEmail();
        id = users.findByEmailAndDeletedAtIsNull(email).orElseThrow().getId();
    }

    UserEntity learner() {
        var user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(user.getId() + "@example.test");
        user.setPasswordHash(encoder.encode(OLD));
        user.setDisplayName("Learner");
        user.setCefrLevel("B1");
        user.setRole("LEARNER");
        user.setEmailVerified(false);
        user.setCreatedAt(Instant.now());
        return users.save(user);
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

    /** One database session for the whole request, as in the web layer: a user read early stays in use. */
    void inOneRequest(Runnable work) {
        var session = factory.createEntityManager();
        TransactionSynchronizationManager.bindResource(factory, new EntityManagerHolder(session));
        try {
            work.run();
        } finally {
            TransactionSynchronizationManager.unbindResource(factory);
            session.close();
        }
    }

    static void inAnotherRequest(Runnable work) { CompletableFuture.runAsync(work).join(); }

    static UpdateProfileRequest rename(String name) { return new UpdateProfileRequest(name, null, null, null, null, null); }

    int me(String token) {
        try {
            return http.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/users/me"))
                    .header("Authorization", "Bearer " + token).build(), HttpResponse.BodyHandlers.ofString()).statusCode();
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    @Test void anOldProfileCopyCannotUndoASuspension() {
        var admin = learner();
        inOneRequest(() -> {
            var old = users.findById(id).orElseThrow();
            inAnotherRequest(() -> auth.suspendUser(admin, id, new SuspendRequest("test")));
            assertThatThrownBy(() -> auth.updateProfile(old, rename("New name"))).hasMessageContaining("401");
        });
        assertThat(users.findById(id).orElseThrow().isSuspended()).isTrue();
    }

    @Test void anOldProfileCopyCannotUndoAPasswordReset() {
        String code = requestReset(email);
        inOneRequest(() -> {
            var old = users.findById(id).orElseThrow();
            inAnotherRequest(() -> assertThat(reset(email, code, NEW)).isEqualTo(200));
            assertThat(auth.updateProfile(old, rename("New name")).displayName()).isEqualTo("New name");
        });
        assertThat(login(email, NEW)).isEqualTo(200);
        assertThat(login(email, OLD)).isEqualTo(401);
    }

    @Test void theOldPasswordCannotDeleteTheAccountAfterAReset() {
        String code = requestReset(email);
        inOneRequest(() -> {
            var old = users.findById(id).orElseThrow();
            inAnotherRequest(() -> assertThat(reset(email, code, NEW)).isEqualTo(200));
            assertThatThrownBy(() -> auth.deleteAccount(old, new DeleteAccountRequest(OLD))).hasMessageContaining("Wrong password");
        });
        assertThat(users.findById(id).orElseThrow().getDeletedAt()).isNull();
    }

    @Test void aSignInWaitsForAResetThatIsBeingSaved() throws Exception {
        var signIn = new CompletableFuture<Integer>();
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            var user = users.findById(id).orElseThrow();
            user.setPasswordHash(encoder.encode(NEW));
            users.saveAndFlush(user);
            signIn.completeAsync(() -> login(email, OLD));
            sleep(700);
        });
        assertThat(signIn.get(10, TimeUnit.SECONDS)).isEqualTo(401);
    }

    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ex) { throw new IllegalStateException(ex); }
    }

    @Test void aTokenFromBeforeAResetIsRefused() {
        String token = jwt.generateToken(users.findById(id).orElseThrow());
        assertThat(me(token)).isEqualTo(200);
        String code = requestReset(email);
        sleep(1100); // Tokens carry whole seconds.
        assertThat(reset(email, code, NEW)).isEqualTo(200);
        assertThat(me(token)).isEqualTo(401);
        assertThat(me(jwt.generateToken(users.findById(id).orElseThrow()))).isEqualTo(200);
    }

    @Test void aSecondRegistrationOfTheSameEmailIs409() throws Exception {
        String wanted = UUID.randomUUID() + "@example.test";
        var second = new CompletableFuture<Integer>();
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            var first = users.findById(id).orElseThrow();
            first.setEmail(wanted);
            users.saveAndFlush(first); // Not committed yet, so the second registration cannot see it.
            second.completeAsync(() -> post("register",
                    Map.of("email", wanted, "password", NEW, "display_name", "Second", "cefr_level", "B1")).statusCode());
            sleep(700);
        });
        assertThat(second.get(10, TimeUnit.SECONDS)).isEqualTo(409);
        verify(mail, never()).sendVerificationCode(eq(wanted), anyString());
    }
}
