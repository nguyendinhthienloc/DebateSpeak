package org.debatespeak.authify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.repository.AccountSuspensionRepository;
import org.debatespeak.authify.repository.AuthSessionRepository;
import org.debatespeak.authify.repository.UserRepository;
import org.debatespeak.authify.service.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * PA5 access-control cases TC-SEC-01 to TC-SEC-06 (docs/pa5/test_cases/loc_factcheck_security.md).
 * Runs against an in-memory H2 database so it needs no PostgreSQL.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:access;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "app.jwt.secret=access-control-test-secret-at-least-32-bytes",
        "JWT_SECRET=access-control-test-secret-at-least-32-bytes"
})
@AutoConfigureMockMvc
class AccessControlTests {

    private static final String PASSWORD = "Correct-Horse-9";

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired AuthSessionRepository sessions;
    @Autowired AccountSuspensionRepository suspensions;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder encoder;

    private UserEntity alice;
    private UserEntity bob;

    @BeforeEach
    void createLearners() {
        alice = learner("alice");
        bob = learner("bob");
    }

    @Test
    void tcSec01_nonParticipantCannotReadRoom() throws Exception {
        String roomId = createRoom(alice);
        mvc.perform(get("/api/v1/rooms/" + roomId).header("Authorization", bearer(alice)))
                .andExpect(status().isOk());

        MvcResult result = mvc.perform(get("/api/v1/rooms/" + roomId).header("Authorization", bearer(bob)))
                .andReturn();

        assertThat(result.getResponse().getStatus()).isIn(403, 404);
        String body = result.getResponse().getContentAsString();
        assertThat(body).doesNotContain("motion").doesNotContain(alice.getEmail());
    }

    @Test
    void tcSec02_nonParticipantCannotGetLiveKitToken() throws Exception {
        String roomId = createRoom(alice);

        MvcResult result = mvc.perform(post("/api/v1/rooms/" + roomId + "/token").header("Authorization", bearer(bob)))
                .andExpect(status().isForbidden())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain("\"token\"");
    }

    @Test
    void tcSec03_nonParticipantCannotChangeReadiness() throws Exception {
        String roomId = createRoom(alice);
        String code = JsonPath.read(roomJson(alice, roomId), "$.code");
        mvc.perform(post("/api/v1/rooms/join")
                        .header("Authorization", bearer(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isOk());
        UserEntity carol = learner("carol");

        mvc.perform(put("/api/v1/rooms/" + roomId + "/ready")
                        .header("Authorization", bearer(carol))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"consent\":true,\"input\":\"voice\"}"))
                .andExpect(status().isForbidden());

        assertThat((String) JsonPath.read(roomJson(alice, roomId), "$.status")).isEqualTo("READY");
    }

    @Test
    void tcSec03_strangerLearnsNothingAboutLobbyRoom() throws Exception {
        String roomId = createRoom(alice);

        MvcResult result = mvc.perform(put("/api/v1/rooms/" + roomId + "/ready")
                        .header("Authorization", bearer(bob))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"consent\":true,\"input\":\"voice\"}"))
                .andReturn();

        assertThat(result.getResponse().getStatus()).isIn(403, 404);
        assertThat((String) JsonPath.read(roomJson(alice, roomId), "$.status")).isEqualTo("LOBBY");
    }

    @Test
    void tcSec03_strangerCannotUnreadyLobbyRoom() throws Exception {
        String roomId = createRoom(alice);

        MvcResult result = mvc.perform(delete("/api/v1/rooms/" + roomId + "/ready")
                        .header("Authorization", bearer(bob)))
                .andReturn();

        assertThat(result.getResponse().getStatus()).isIn(403, 404);
    }

    @Test
    void tcSec04_learnerCannotUseAdminEndpoints() throws Exception {
        mvc.perform(get("/api/v1/admin/users").param("email", bob.getEmail()).header("Authorization", bearer(alice)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/admin/users/" + bob.getId() + "/suspend")
                        .header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"test\"}"))
                .andExpect(status().isForbidden());

        assertThat(users.findById(bob.getId()).orElseThrow().isSuspended()).isFalse();
    }

    @Test
    void tcSec05_userCannotRevokeAnotherUsersSession() throws Exception {
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + bob.getEmail() + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk());
        String bobSessions = mvc.perform(get("/api/v1/auth/sessions").header("Authorization", bearer(bob)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String bobSessionId = JsonPath.read(bobSessions, "$.sessions[0].id");

        MvcResult result = mvc.perform(delete("/api/v1/auth/sessions/" + bobSessionId).header("Authorization", bearer(alice)))
                .andReturn();

        assertThat(result.getResponse().getStatus()).isIn(403, 404);
        String after = mvc.perform(get("/api/v1/auth/sessions").header("Authorization", bearer(bob)))
                .andReturn().getResponse().getContentAsString();
        assertThat(after).contains(bobSessionId);
    }

    @Test
    void tcSec06_missingOrTamperedTokenIsRejected() throws Exception {
        mvc.perform(get("/api/v1/users/me")).andExpect(status().isUnauthorized());

        String token = jwt.generateToken(alice);
        int lastDot = token.lastIndexOf('.');
        char flipped = token.charAt(lastDot + 1) == 'A' ? 'B' : 'A';
        String tampered = token.substring(0, lastDot + 1) + flipped + token.substring(lastDot + 2);

        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + tampered))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/users/me").header("Authorization", bearer(alice)))
                .andExpect(status().isOk());
    }

    @Test
    void concurrentRefreshesWithTheSameCookieBothSucceed() throws Exception {
        MvcResult login = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + alice.getEmail() + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie cookie = refreshCookie(login);
        String originalSecret = cookie.getValue().split("\\.", 2)[1];
        UUID familyId = UUID.fromString(cookie.getValue().split("\\.", 2)[0]);
        String initialHash = sessions.findById(familyId).orElseThrow().getCurrentToken();
        assertThat(initialHash).matches("[0-9a-f]{64}").isNotEqualTo(originalSecret);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Callable<MvcResult> refresh = () -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("Concurrent refresh test did not start");
                }
                return mvc.perform(post("/api/v1/auth/refresh")
                                .cookie(cookie)
                                .header("X-DebateSpeak-Client", "web"))
                        .andReturn();
            };
            Future<MvcResult> first = executor.submit(refresh);
            Future<MvcResult> second = executor.submit(refresh);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            MvcResult firstResult = first.get(10, TimeUnit.SECONDS);
            MvcResult secondResult = second.get(10, TimeUnit.SECONDS);
            assertThat(firstResult.getResponse().getStatus()).isEqualTo(200);
            assertThat(secondResult.getResponse().getStatus()).isEqualTo(200);
            String rotatedCookie = refreshCookie(firstResult).getValue();
            assertThat(rotatedCookie).isEqualTo(refreshCookie(secondResult).getValue());
            var rotatedSession = sessions.findById(familyId).orElseThrow();
            assertThat(rotatedSession.getPreviousToken()).isEqualTo(initialHash);
            assertThat(rotatedSession.getCurrentToken()).matches("[0-9a-f]{64}")
                    .isNotEqualTo(rotatedCookie.split("\\.", 2)[1]);
        } finally {
            start.countDown();
            executor.shutdownNow();
        }
    }

    @Test
    void refreshTokenReuseCommitsSessionRevocation() throws Exception {
        MvcResult login = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + alice.getEmail() + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie originalCookie = refreshCookie(login);
        UUID familyId = UUID.fromString(originalCookie.getValue().split("\\.", 2)[0]);

        mvc.perform(post("/api/v1/auth/refresh")
                        .cookie(originalCookie)
                        .header("X-DebateSpeak-Client", "web"))
                .andExpect(status().isOk());
        var session = sessions.findById(familyId).orElseThrow();
        session.setRotatedAt(Instant.now().minusSeconds(31));
        sessions.save(session);

        mvc.perform(post("/api/v1/auth/refresh")
                        .cookie(originalCookie)
                        .header("X-DebateSpeak-Client", "web"))
                .andExpect(status().isUnauthorized());

        assertThat(sessions.findById(familyId).orElseThrow().isRevoked()).isTrue();
    }

    @Test
    void aRefreshAskedAgainAfterTwentySecondsStillWorks() throws Exception {
        MvcResult login = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + alice.getEmail() + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        Cookie original = refreshCookie(login);
        String[] parts = original.getValue().split("\\.", 2);
        UUID familyId = UUID.fromString(parts[0]);
        mvc.perform(post("/api/v1/auth/refresh").cookie(original).header("X-DebateSpeak-Client", "web"))
                .andExpect(status().isOk());

        // The same rotation, but 20 seconds ago. The next secret is made from that time.
        Instant rotatedAt = Instant.now().minusSeconds(20).truncatedTo(ChronoUnit.MILLIS);
        String next = jwt.deriveRefreshSecret(familyId, parts[1], rotatedAt);
        var session = sessions.findById(familyId).orElseThrow();
        session.setRotatedAt(rotatedAt);
        session.setCurrentToken(HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(next.getBytes(StandardCharsets.UTF_8))));
        sessions.save(session);

        MvcResult again = mvc.perform(post("/api/v1/auth/refresh").cookie(original).header("X-DebateSpeak-Client", "web"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(refreshCookie(again).getValue()).isEqualTo(familyId + "." + next);
    }

    @Test
    void profilePatchPreservesOmittedNativeLanguage() throws Exception {
        alice.setNativeLanguage("Vietnamese");
        users.save(alice);

        mvc.perform(patch("/api/v1/users/me")
                        .header("Authorization", bearer(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cefr_level\":\"B2\"}"))
                .andExpect(status().isOk());

        assertThat(users.findById(alice.getId()).orElseThrow().getNativeLanguage()).isEqualTo("Vietnamese");
    }

    @Test
    void suspensionReasonAcceptsFiveHundredCharacters() throws Exception {
        UserEntity admin = learner("admin");
        admin.setRole("ADMIN");
        users.save(admin);
        String reason = "r".repeat(500);

        mvc.perform(post("/api/v1/admin/users/" + bob.getId() + "/suspend")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"" + reason + "\"}"))
                .andExpect(status().isOk());

        assertThat(suspensions.findFirstByUserIdAndLiftedAtIsNullOrderByCreatedAtDesc(bob.getId())
                .orElseThrow().getReason()).hasSize(500);

        mvc.perform(post("/api/v1/admin/users/" + bob.getId() + "/suspend")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"" + "r".repeat(501) + "\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    private UserEntity learner(String name) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(name + "-" + UUID.randomUUID() + "@example.test");
        user.setPasswordHash(encoder.encode(PASSWORD));
        user.setDisplayName(name);
        user.setCefrLevel("B1");
        user.setRole("LEARNER");
        user.setEmailVerified(true);
        user.setCreatedAt(Instant.now());
        return users.save(user);
    }

    private String bearer(UserEntity user) {
        return "Bearer " + jwt.generateToken(user);
    }

    private Cookie refreshCookie(MvcResult result) {
        String header = result.getResponse().getHeader("Set-Cookie");
        String prefix = "debatespeak_refresh=";
        assertThat(header).startsWith(prefix);
        String value = header.substring(prefix.length(), header.indexOf(';'));
        return new Cookie("debatespeak_refresh", value);
    }

    private String roomJson(UserEntity viewer, String roomId) throws Exception {
        return mvc.perform(get("/api/v1/rooms/" + roomId).header("Authorization", bearer(viewer)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private String createRoom(UserEntity creator) throws Exception {
        String body = mvc.perform(post("/api/v1/rooms")
                        .header("Authorization", bearer(creator))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topic_id\":\"topic-1\",\"format\":\"FREE_FLOW\",\"duration_minutes\":10,\"side\":\"FOR\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }
}
