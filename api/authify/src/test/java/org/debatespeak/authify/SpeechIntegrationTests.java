package org.debatespeak.authify;

import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.debatespeak.authify.dto.*;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.service.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.*;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties={
        "server.address=127.0.0.1",
        "spring.datasource.url=jdbc:h2:mem:speech;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "app.analysis-url="})
class SpeechIntegrationTests {
    static final String KEY = UUID.randomUUID().toString();
    static final String SIGNING = UUID.randomUUID().toString();
    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry props) {
        props.add("app.internal-worker-secret", () -> KEY);
        props.add("app.jwt.secret", () -> SIGNING);
        props.add("JWT_SECRET", () -> SIGNING);
        String dbPort = System.getProperty("speech.pgPort");
        if (dbPort != null) {
            int localPort = Integer.parseInt(dbPort);
            props.add("spring.datasource.url", () -> "jdbc:postgresql://127.0.0.1:" + localPort + "/speech_test");
            props.add("spring.datasource.username", () -> "postgres");
            props.add("spring.datasource.password", () -> System.getenv("POSTGRES_PASSWORD"));
            props.add("spring.jpa.hibernate.ddl-auto", () -> "update");
            props.add("spring.jpa.properties.hibernate.dialect", () -> "org.hibernate.dialect.PostgreSQLDialect");
        }
    }

    @Autowired UserRepository users;
    @Autowired RoomService service;
    @Autowired RoomRepository rooms;
    @Autowired DebateSessionRepository sessions;
    @Autowired TranscriptSegmentRepository lines;
    @Autowired FeedbackReportStore feedbackReports;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper mapper;
    @Value("${local.server.port}") int port;
    final HttpClient http = HttpClient.newHttpClient();
    UserEntity a, b;
    UUID id;
    String base;
    static final String SNAPSHOT = "/internal/transcription/rooms";

    UserEntity learner(String name) {
        var user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setEmail(user.getId() + "@example.test");
        user.setPasswordHash(UUID.randomUUID().toString());
        user.setDisplayName(name);
        user.setCefrLevel("B1");
        user.setRole("LEARNER");
        user.setEmailVerified(true);
        user.setCreatedAt(Instant.now());
        return users.save(user);
    }

    @BeforeEach void start() {
        base = "http://127.0.0.1:" + port + "/api/v1";
        a = learner("A");
        b = learner("B");
        var room = service.create(a, new RoomRequests.Create("topic-1", "FREE_FLOW", 10, "FOR"));
        id = room.id();
        service.join(b, room.code());
        service.ready(a, id, new RoomRequests.Ready(true, "VOICE"));
    }

    void ready(String mode) {
        service.ready(b, id, new RoomRequests.Ready(true, mode));
        var room = rooms.findById(id).orElseThrow();
        room.setStartedAt(Instant.now().minusSeconds(3));
        rooms.save(room);
    }

    String call(String path, String key, Object body, int expected) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create(base + path));
        if (key != null) builder.header(path.startsWith("/internal/") ? "X-Internal-Secret" : "Authorization", key);
        if (body != null) builder.header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
        var response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path + " response " + response.body()).isEqualTo(expected);
        return response.body();
    }

    @Test void consentAndAccess() throws Exception {
        call(SNAPSHOT, null, null, 401);
        call(SNAPSHOT, jwt.generateToken(a), null, 401);
        assertThat(call(SNAPSHOT, KEY, null, 200)).doesNotContain(id.toString());
        ready("TYPE");
        assertThat(call(SNAPSHOT, KEY, null, 200)).doesNotContain(id.toString());
        call("/rooms/" + id + "/transcript", "Bearer " + jwt.generateToken(learner("outsider")), null, 403);
        call("/rooms/" + id + "/transcript", "Bearer " + jwt.generateToken(a), null, 409);
    }

    @Test void assignmentsSayHowLongTheDebateHasRun() throws Exception {
        ready("VOICE");
        var assignment = mapper.readTree(call(SNAPSHOT, KEY, null, 200)).valueStream()
                .filter(row -> row.get("room_id").asString().equals(id.toString())).findFirst().orElseThrow();
        assertThat(assignment.get("elapsed_ms").asLong()).isBetween(3_000L, 10_000L);
    }

    @Test void debatersSeeThatAnInterruptedRoomIsNotTranscribed() throws Exception {
        ready("VOICE");
        call(SNAPSHOT + "?interrupted=" + UUID.randomUUID() + "&interrupted=" + id, KEY, null, 200);
        assertThat(service.get(a, id).captions()).isEqualTo("UNAVAILABLE");
        call(SNAPSHOT, KEY, null, 200);
        assertThat(service.get(a, id).captions()).isEqualTo("ON");
    }

    /** Moves the start and the end of a finished debate back in time. */
    void endedAgo(int seconds) {
        var room = rooms.findById(id).orElseThrow();
        room.setStartedAt(room.getStartedAt().minusSeconds(seconds));
        room.setEndedAt(room.getEndedAt().minusSeconds(seconds));
        rooms.save(room);
    }

    Map<String,Object> spoken(int seq, long atMs) {
        return Map.of("room_id", id, "speaker_id", a.getId(), "session_id", sessions.findByRoomId(id).orElseThrow().getId(),
                "seq", seq, "source", "SPOKEN", "at_ms", atMs, "text", "The last sentence.", "words", List.of(), "unclear", List.of());
    }

    @Test void aLineSpokenBeforeTheEndIsSavedJustAfterIt() throws Exception {
        ready("VOICE");
        service.end(a, id, new RoomRequests.End("MANUAL"));
        String path = "/internal/rooms/" + id + "/transcript/segments";
        assertThat(call(SNAPSHOT, KEY, null, 200)).contains(id.toString(), "ENDING");
        call(path, KEY, spoken(1, 1_000), 200);
        String transcript = "/rooms/" + id + "/transcript";
        assertThat(call(transcript, "Bearer " + jwt.generateToken(b), null, 200)).contains("The last sentence.", "PROCESSING");
        endedAgo(8);
        assertThat(call(SNAPSHOT, KEY, null, 200)).doesNotContain(id.toString());
        call(path, KEY, spoken(2, 1_500), 409);
        assertThat(call(transcript, "Bearer " + jwt.generateToken(b), null, 200)).contains("PARTIAL");
    }

    @Test void aLineSpokenAfterTheEndIsRefused() throws Exception {
        ready("VOICE");
        service.end(a, id, new RoomRequests.End("MANUAL"));
        call("/internal/rooms/" + id + "/transcript/segments", KEY, spoken(1, 60_000), 409);
    }

    @Test void nothingIsSavedAfterAModeratorEndsTheDebate() throws Exception {
        ready("VOICE");
        service.end(a, id, new RoomRequests.End("MANUAL"));
        var room = rooms.findById(id).orElseThrow();
        room.setEndReason("MODERATED");
        rooms.save(room);
        assertThat(call(SNAPSHOT, KEY, null, 200)).doesNotContain(id.toString());
        call("/internal/rooms/" + id + "/transcript/segments", KEY, spoken(1, 1_000), 409);
    }

    @Test void aRoomPastItsTimeIsEndingBeforeAnyoneOpensIt() throws Exception {
        ready("VOICE");
        var room = rooms.findById(id).orElseThrow();
        room.setStartedAt(Instant.now().minusSeconds(room.getDurationSeconds() + 2));
        rooms.save(room);
        assertThat(call(SNAPSHOT, KEY, null, 200)).contains(id.toString(), "ENDING");
        call("/internal/rooms/" + id + "/transcript/segments", KEY, spoken(1, 1_000), 200);
    }

    @Test void aRoomThatEndsDuringThePollIsNamedOnce() {
        ready("VOICE");
        // The end commits between the two queries. Both then give the same loaded room.
        var room = List.of(rooms.findById(id).orElseThrow());
        var changing = org.mockito.Mockito.mock(RoomRepository.class, call -> room);
        var api = new TranscriptionService(changing, participants, sessions, lines, users, topics, mapper);
        assertThat(api.assignments(Set.of())).hasSize(1);
    }

    @Autowired RoomParticipantRepository participants;
    @Autowired TopicRepository topics;

    @Test void analysisWaitsForTheLastVoiceLines() throws Exception {
        ready("VOICE");
        service.turn(a, id, new RoomRequests.Turn("First statement"));
        service.turn(b, id, new RoomRequests.Turn("Second statement"));
        service.end(a, id, new RoomRequests.End("MANUAL"));
        var session = sessions.findByRoomId(id).orElseThrow();
        session.setAnalysisDispatch("PENDING");
        sessions.save(session);
        var bodies = new java.util.concurrent.CopyOnWriteArrayList<String>();
        var server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/internal/analysis/" + session.getId(), exchange -> {
            if (exchange.getRequestMethod().equals("PUT") &&
                    ("Bearer " + KEY).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                bodies.add(new String(exchange.getRequestBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
            }
            exchange.sendResponseHeaders(bodies.size() == 1 ? 503 : 202, -1);
            exchange.close();
        });
        server.start();
        try {
            var dispatch = new AnalysisDispatch(sessions, rooms, participants, topics, lines, users, feedbackReports, mapper,
                    "http://127.0.0.1:" + server.getAddress().getPort(), KEY);
            dispatch.sendPending();
            assertThat(bodies).isEmpty();
            assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("PENDING");
            endedAgo(11);
            dispatch.sendPending();
            dispatch.sendPending();
            assertThat(bodies).hasSize(1); // The next try is five seconds away.
            var waiting = sessions.findByRoomId(id).orElseThrow();
            org.springframework.test.util.ReflectionTestUtils.setField(waiting, "nextAttemptAt", Instant.now().minusSeconds(1));
            sessions.save(waiting);
            dispatch.sendPending();
            dispatch.sendPending();
            assertThat(bodies).hasSize(2);
            assertThat(bodies.get(0)).isEqualTo(bodies.get(1));
            var request = mapper.readTree(bodies.get(0));
            assertThat(request.get("segments").size()).isEqualTo(2);
            assertThat(request.get("segments").get(0).has("source")).isFalse();
            assertThat(request.get("segments").get(0).has("words")).isFalse();
            assertThat(request.get("consent").get(a.getId().toString()).asBoolean()).isTrue();
            assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("ACCEPTED");
        } finally {
            server.stop(0);
        }
    }

    @Test void concurrentSequencesAndReplay() throws Exception {
        ready("VOICE");
        var session = sessions.findByRoomId(id).orElseThrow().getId();
        String path = "/internal/rooms/" + id + "/transcript/segments";
        var data = new HashMap<String,Object>(Map.of("room_id", id, "speaker_id", a.getId(),
                "session_id", session, "seq", 1, "source", "SPOKEN", "at_ms", 200,
                "text", "a".repeat(600), "words", List.of(), "unclear", List.of(List.of(0,1))));
        call(path, null, data, 401);
        var first = call(path, KEY, data, 200);
        assertThat(call(path, KEY, data, 200)).isEqualTo(first);
        data.put("text", "second");
        call(path, KEY, data, 409);
        data.put("speaker_id", UUID.randomUUID());
        call(path, KEY, data, 409);
        data.put("speaker_id", b.getId());
        data.put("session_id", UUID.randomUUID());
        call(path, KEY, data, 409);
        data.put("session_id", session);
        data.put("at_ms", 100);
        data.put("unclear", List.of(List.of(0, 20)));
        call(path, KEY, data, 422);
        data.put("unclear", List.of());
        call(path, KEY, data, 200);
        service.turn(a, id, new RoomRequests.Turn("typed"));
        assertThat(service.turns(a, id, 0).turns()).hasSize(1);
        assertThat(lines.findByRoomIdOrderByAtMsAscSeqAsc(id)).hasSize(3);
        assertThat(call(SNAPSHOT, KEY, null, 200)).contains(id.toString());
        assertThat(service.get(a, id).captions()).isEqualTo("ON");
        var ended = service.end(a, id, new RoomRequests.End("MANUAL"));
        assertThat(ended.hasTranscript()).isTrue();
        assertThat(ended.captions()).isNull();
        endedAgo(8);
        call(path, KEY, data, 409);
        assertThat(call(SNAPSHOT, KEY, null, 200)).doesNotContain(id.toString());
        var result = mapper.readTree(call("/rooms/"+id+"/transcript","Bearer "+jwt.generateToken(b), null, 200));
        assertThat(result.get("lines").get(0).get("text").asString()).isEqualTo("second");
        assertThat(result.get("lines").size()).isEqualTo(3);
    }

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="speech.python", matches=".+")
    void pythonWorkerRoundTrip() throws Exception {
        runWorker("speech_roundtrip.py");
    }

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="speech.rtc", matches="true")
    void syntheticLiveKitRoundTrip() throws Exception {
        assertThat(System.getenv("LIVEKIT_URL")).isEqualTo("ws://127.0.0.1:7880");
        runWorker("speech_rtc.py");
    }

    void runWorker(String script) throws Exception {
        ready("VOICE");
        var root = Path.of("../..").toAbsolutePath().normalize();
        var pb = new ProcessBuilder(System.getProperty("speech.python"), "tests/integration/" + script)
                .directory(root.toFile()).redirectErrorStream(true);
        var env = pb.environment();
        env.put("PYTHONPATH", root + java.io.File.pathSeparator + root.resolve("api"));
        env.put("API_BASE_URL", base);
        env.put("INTERNAL_WORKER_SECRET", KEY);
        env.put("TEST_ROOM", id.toString());
        env.put("TEST_BEARER", jwt.generateToken(a));
        env.put("TEST_OTHER", jwt.generateToken(b));
        var log = java.nio.file.Files.createTempFile("speech-test-", ".log");
        pb.redirectOutput(log.toFile());
        var process = pb.start();
        try {
            boolean finished = process.waitFor(65, TimeUnit.SECONDS);
            String output = java.nio.file.Files.readString(log);
            assertThat(finished).as("Python worker timed out: %s", output).isTrue();
            assertThat(process.exitValue()).as("Python worker failed: %s", output).isZero();
        } finally {
            process.destroyForcibly().waitFor();
            java.nio.file.Files.deleteIfExists(log);
        }
    }
}
