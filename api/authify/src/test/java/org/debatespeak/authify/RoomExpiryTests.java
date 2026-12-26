package org.debatespeak.authify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.util.UUID;
import org.debatespeak.authify.entity.RoomEntity;
import org.debatespeak.authify.entity.UserEntity;
import org.debatespeak.authify.repository.RoomRepository;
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

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:room-expiry;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "app.jwt.secret=room-expiry-test-secret-at-least-32-bytes",
        "JWT_SECRET=room-expiry-test-secret-at-least-32-bytes"
})
@AutoConfigureMockMvc
class RoomExpiryTests {

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired RoomRepository rooms;
    @Autowired JwtService jwt;
    @Autowired PasswordEncoder encoder;

    private UserEntity creator;
    private UserEntity guest;

    @BeforeEach
    void createUsers() {
        creator = learner("creator");
        guest = learner("guest");
    }

    @Test
    void expiredRoomLookupReturnsNotFoundAndPersistsExpiry() throws Exception {
        CreatedRoom created = createRoom();
        expire(created.id());

        mvc.perform(post("/api/v1/rooms/lookup")
                        .header("Authorization", bearer(creator))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + created.code() + "\"}"))
                .andExpect(status().isNotFound());

        assertExpired(created.id());
    }

    @Test
    void joiningExpiredRoomReturnsNotFoundAndPersistsExpiry() throws Exception {
        CreatedRoom created = createRoom();
        expire(created.id());

        mvc.perform(post("/api/v1/rooms/join")
                        .header("Authorization", bearer(guest))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + created.code() + "\"}"))
                .andExpect(status().isNotFound());

        assertExpired(created.id());
    }

    private CreatedRoom createRoom() throws Exception {
        MvcResult result = mvc.perform(post("/api/v1/rooms")
                        .header("Authorization", bearer(creator))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"topic_id\":\"topic-1\",\"format\":\"FREE_FLOW\",\"duration_minutes\":10,\"side\":\"FOR\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        String body = result.getResponse().getContentAsString();
        return new CreatedRoom(UUID.fromString(JsonPath.read(body, "$.id")), JsonPath.read(body, "$.code"));
    }

    private void expire(UUID roomId) {
        RoomEntity room = rooms.findById(roomId).orElseThrow();
        room.setExpiresAt(Instant.now().minusSeconds(1));
        rooms.saveAndFlush(room);
    }

    private void assertExpired(UUID roomId) {
        RoomEntity room = rooms.findById(roomId).orElseThrow();
        assertThat(room.getStatus()).isEqualTo("CANCELLED");
        assertThat(room.getEndReason()).isEqualTo("EXPIRED");
        assertThat(room.getCode()).isNull();
    }

    private UserEntity learner(String name) {
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(name + "-" + UUID.randomUUID() + "@example.test");
        user.setPasswordHash(encoder.encode("Correct-Horse-9"));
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

    private record CreatedRoom(UUID id, String code) { }
}
