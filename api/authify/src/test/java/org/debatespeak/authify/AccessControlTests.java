package org.debatespeak.authify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.UUID;
import org.debatespeak.authify.entity.UserEntity;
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
