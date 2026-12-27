package org.debatespeak.authify;

import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import com.sun.net.httpserver.HttpServer;
import org.debatespeak.authify.dto.*;
import org.debatespeak.authify.entity.*;
import org.debatespeak.authify.exception.ApiException;
import org.debatespeak.authify.repository.*;
import org.debatespeak.authify.service.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.*;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties={
        "server.address=127.0.0.1",
        "spring.datasource.url=jdbc:h2:mem:reports;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "app.analysis-url="})
class PostDebateTests {
    static final String KEY = UUID.randomUUID().toString();
    static final String SIGNING = UUID.randomUUID().toString();
    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry props) {
        props.add("app.analysis-url", () -> "http://127.0.0.1:" + server.getAddress().getPort());
        props.add("app.analysis-token", () -> KEY);
        props.add("app.livekit.url", () -> "");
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
    @Autowired FeedbackReportRepository reportRows;
    @Autowired RoomListenerRepository listenerRows;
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

    static final com.sun.net.httpserver.HttpServer server;
    static volatile boolean feedbackUnavailable;
    static volatile String partStatus = "READY";
    /** Parts that differ from `partStatus`. */
    static volatile Map<String,String> parts = Map.of();
    static volatile boolean canRetry = true;
    static volatile UUID brokenJob;
    static volatile int sendStatus = 202;
    static volatile int retryStatus = 202;
    static volatile String sentJob;
    static volatile long deleteMillis;
    static final AtomicInteger retries = new AtomicInteger();
    static {
        try {
            server = com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1",0),0);
            server.createContext("/internal/analysis/", exchange -> {
                // Uvicorn cannot upgrade a cleartext request to HTTP/2.
                if (exchange.getRequestHeaders().containsKey("Upgrade")) {
                    exchange.sendResponseHeaders(422,-1);
                } else if (!("Bearer "+KEY).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                    exchange.sendResponseHeaders(401,-1);
                } else if (exchange.getRequestURI().getPath().contains("/" + brokenJob + "/")) {
                    exchange.sendResponseHeaders(500,-1);
                } else if (exchange.getRequestMethod().equals("GET") && feedbackUnavailable) {
                    exchange.sendResponseHeaders(404,-1);
                } else if (exchange.getRequestMethod().equals("GET")) {
                    var data = new HashMap<String,Object>();
                    for (String key : List.of("summary","language","argument","practice","evidence"))
                        data.put(key,Map.of("status",parts.getOrDefault(key,partStatus)));
                    data.put("motion",exchange.getRequestURI().getQuery());
                    data.put("private_record","hidden");
                    data.put("can_retry",canRetry);
                    var bytes = new ObjectMapper().writeValueAsBytes(data);
                    exchange.sendResponseHeaders(200,bytes.length);
                    exchange.getResponseBody().write(bytes);
                } else if (exchange.getRequestURI().getPath().endsWith("/retry")) {
                    retries.incrementAndGet();
                    exchange.sendResponseHeaders(retryStatus,-1);
                } else {
                    if (exchange.getRequestMethod().equals("DELETE")) pause(deleteMillis);
                    if (exchange.getRequestMethod().equals("PUT")) sentJob = new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8);
                    exchange.sendResponseHeaders(exchange.getRequestMethod().equals("DELETE")?204:sendStatus,-1);
                }
                exchange.close();
            });
            server.start();
        } catch (Exception ex) { throw new ExceptionInInitializerError(ex); }
    }

    @AfterAll static void stop() { server.stop(0); }

    static void pause(long millis) {
        try { Thread.sleep(millis); } catch (InterruptedException ex) { Thread.currentThread().interrupt(); }
    }

    interface MediaTest { void run(List<String> calls) throws Exception; }

    /** A local server in place of LiveKit. Each call takes `millis`. */
    void withLiveKit(long millis, MediaTest test) throws Exception {
        var calls = new CopyOnWriteArrayList<String>();
        var media = HttpServer.create(new java.net.InetSocketAddress("127.0.0.1",0),0);
        media.setExecutor(java.util.concurrent.Executors.newCachedThreadPool());
        media.createContext("/twirp/livekit.RoomService/", exchange -> {
            String method = exchange.getRequestURI().getPath().replaceFirst(".*/","");
            calls.add(method + " " + new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            pause(millis);
            exchange.sendResponseHeaders(200,-1);
            exchange.close();
        });
        media.start();
        String url = "http://127.0.0.1:" + media.getAddress().getPort();
        var settings = Map.of("liveKitUrl",url,"liveKitKey","test-key","liveKitSecret","test-secret","mediaAdminUrl",url);
        var old = new HashMap<String,Object>();
        try {
            settings.forEach((name,value) -> {
                old.put(name,ReflectionTestUtils.getField(service,name));
                ReflectionTestUtils.setField(service,name,value);
            });
            test.run(calls);
        } finally {
            old.forEach((name,value) -> ReflectionTestUtils.setField(service,name,value));
            media.stop(0);
        }
    }

    static void within(long millis, java.util.function.BooleanSupplier done) {
        long limit = System.nanoTime() + millis * 1_000_000;
        while (!done.getAsBoolean() && System.nanoTime() < limit) pause(20);
        assertThat(done.getAsBoolean()).as("within " + millis + " ms").isTrue();
    }

    boolean audioClosed(List<String> calls) {
        return calls.stream().anyMatch(call -> call.startsWith("DeleteRoom") && call.contains(id.toString()));
    }

    /** The debate has just used up its ten minutes. */
    void timeIsUp() {
        var room = rooms.findById(id).orElseThrow();
        room.setStartedAt(Instant.now().minusSeconds(601));
        rooms.save(room);
    }

    UserEntity moderator() {
        var admin = learner("moderator");
        admin.setRole("ADMIN");
        return users.save(admin);
    }

    /** Reports the debate and answers with the path that decides on it. */
    String complaint() throws Exception {
        String report = change("POST","/rooms/"+id+"/reports",a,Map.of("reason","OTHER","note","review"),200);
        return "/admin/reports/" + mapper.readTree(report).get("id").asString() + "/resolve";
    }

    @Test void anAbandonedDebateEndsAndIsSentForAnalysis() {
        ready("VOICE");
        service.closeOverdueRooms();
        assertThat(rooms.findById(id).orElseThrow().getStatus()).isEqualTo("LIVE");
        timeIsUp();
        service.closeOverdueRooms();
        var room = rooms.findById(id).orElseThrow();
        assertThat(room.getStatus()).isEqualTo("ENDED");
        assertThat(room.getEndReason()).isEqualTo("TIMER");
        assertThat(room.getEndedAt()).isEqualTo(room.getStartedAt().plusSeconds(600));
        assertThat(session().getAnalysisDispatch()).isEqualTo("PENDING");
    }

    @Test void aDebateAbandonedDaysAgoIsAnalysedOnlyWhenSomeoneAsks() throws Exception {
        ready("TYPE");
        service.turn(a,id,new RoomRequests.Turn("First statement"));
        service.turn(b,id,new RoomRequests.Turn("Second statement"));
        var room = rooms.findById(id).orElseThrow();
        room.setStartedAt(Instant.now().minus(java.time.Duration.ofDays(3)));
        rooms.save(room);
        service.closeOverdueRooms();
        assertThat(rooms.findById(id).orElseThrow().getEndReason()).isEqualTo("TIMER");
        assertThat(session().getAnalysisDispatch()).isEqualTo("FAILED");
        assertThat(offersRetry()).isTrue();
        retryStatus = 404;
        retry();
        dispatch.sendPending();
        assertThat(session().getAnalysisDispatch()).isEqualTo("ACCEPTED");
    }

    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;

    @Test void lookingUpARoomDoesNotUndoItsEnd() throws Exception {
        ready("VOICE");
        var room = rooms.findById(id).orElseThrow();
        room.setExtensionStatus("PENDING");
        room.setExtensionRequestedBy(a.getId());
        room.setExtensionExpiresAt(Instant.now().minusSeconds(1));
        rooms.save(room);
        var lookup = new java.util.concurrent.atomic.AtomicReference<java.util.concurrent.CompletableFuture<Void>>();
        new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
            service.end(a,id,new RoomRequests.End("MANUAL"));
            rooms.flush();
            lookup.set(java.util.concurrent.CompletableFuture.runAsync(() -> service.lookup(a,room.getCode())));
            pause(400);
        });
        lookup.get().handle((done,refused) -> done).get(5,TimeUnit.SECONDS);
        assertThat(rooms.findById(id).orElseThrow().getStatus()).isEqualTo("ENDED");
    }

    @Test void aSuspendedPersonCannotEnterANewDebate() throws Exception {
        change("POST","/admin/users/"+a.getId()+"/suspend",moderator(),Map.of("reason","Abuse"),200);
        change("PUT","/rooms/"+id+"/ready",b,Map.of("consent",true,"input","VOICE"),409);
        assertThat(rooms.findById(id).orElseThrow().getStatus()).isEqualTo("READY");
    }

    @Test void aDebaterFindsTheirLiveRoomWithTheInviteCode() throws Exception {
        ready("VOICE");
        String code = rooms.findById(id).orElseThrow().getCode();
        for (var debater : List.of(a,b))
            assertThat(mapper.readTree(change("POST","/rooms/lookup",debater,Map.of("code",code),200)).get("room_id").asString())
                    .isEqualTo(id.toString());
        timeIsUp();
        change("POST","/rooms/lookup",a,Map.of("code",code),404);
    }

    @Test void aStrangerStillCannotFindALiveRoom() throws Exception {
        ready("VOICE");
        String code = rooms.findById(id).orElseThrow().getCode();
        change("POST","/rooms/lookup",learner("stranger"),Map.of("code",code),404);
    }

    @Test void anOldInviteClosesByItself() {
        UUID invite = service.create(learner("host"),new RoomRequests.Create("topic-1","FREE_FLOW",10,"FOR")).id();
        var room = rooms.findById(invite).orElseThrow();
        room.setExpiresAt(Instant.now().minusSeconds(1));
        rooms.save(room);
        service.closeOverdueRooms();
        room = rooms.findById(invite).orElseThrow();
        assertThat(room.getStatus()).isEqualTo("CANCELLED");
        assertThat(room.getEndReason()).isEqualTo("EXPIRED");
        assertThat(room.getCode()).isNull();
    }

    @Test void endingADebateDoesNotWaitForLiveKit() throws Exception {
        String code = service.audience(a,id,new RoomRequests.Audience(true)).audience().code();
        for (int i = 0; i < 3; i++) service.watch(learner("listener-"+i),code);
        service.audienceConsent(a,id,new RoomRequests.AudienceConsent(true));
        service.audienceConsent(b,id,new RoomRequests.AudienceConsent(true));
        ready("VOICE");
        withLiveKit(2000,calls -> {
            long start = System.nanoTime();
            service.end(a,id,new RoomRequests.End("MANUAL"));
            assertThat(System.nanoTime() - start).isLessThan(1_000_000_000L);
            within(1000,() -> calls.stream().anyMatch(call -> call.startsWith("RemoveParticipant")));
            within(15000,() -> listenerRows.findByMediaRemovalPendingTrue().stream().noneMatch(l -> l.getRoomId().equals(id)));
            assertThat(calls.stream().distinct().filter(call -> call.contains(id.toString()))).hasSize(3);
        });
    }

    @Test void moderatingAFinishedDebateKeepsItsReport() throws Exception {
        ready("VOICE");
        String resolve = complaint();
        timeIsUp();
        change("POST",resolve,moderator(),Map.of("action","END_DEBATE","reason","Review"),409);
        assertThat(rooms.findById(id).orElseThrow().getEndReason()).isEqualTo("TIMER");
        assertThat(session().getAnalysisDispatch()).isEqualTo("PENDING");
    }

    @Test void suspendingSomeoneEndsTheirLiveDebate() throws Exception {
        ready("VOICE");
        withLiveKit(0,calls -> {
            change("POST","/admin/users/"+b.getId()+"/suspend",moderator(),Map.of("reason","Abuse"),200);
            var room = rooms.findById(id).orElseThrow();
            assertThat(room.getStatus()).isEqualTo("ENDED");
            assertThat(room.getEndReason()).isEqualTo("MODERATED");
            assertThat(session().getAnalysisDispatch()).isNull();
            within(2000,() -> audioClosed(calls));
        });
    }

    @Test void aSlowAnalysisServiceDoesNotDelayTheEndOfTheAudio() throws Exception {
        ready("VOICE");
        String resolve = complaint();
        deleteMillis = 4000;
        purges.save(new PurgeEntity(UUID.randomUUID(),"analysis"));
        withLiveKit(0,calls -> {
            change("POST",resolve,moderator(),Map.of("action","END_DEBATE","reason","Review"),200);
            within(2000,() -> audioClosed(calls));
        });
        deleteMillis = 0;
        within(15000,() -> purges.findAll().isEmpty());
    }

    String token(UserEntity user) { return "Bearer "+jwt.generateToken(user); }

    String change(String method,String path,UserEntity user,Object body,int expected) throws Exception {
        var response = http.send(HttpRequest.newBuilder(URI.create(base+path))
                .header("Authorization",token(user)).header("Content-Type","application/json")
                .method(method,HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body))).build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as(path+response.body()).isEqualTo(expected);
        return response.body();
    }

    @Autowired AnalysisDispatch dispatch;
    @Autowired DebatePrivacy privacy;
    @Autowired PurgeRepository purges;

    @AfterEach void drain() throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        do {
            privacy.cleanup();
            if (purges.findAll().isEmpty()) return;
            Thread.sleep(25);
        } while (System.nanoTime() < deadline);
        assertThat(purges.findAll()).isEmpty();
    }

    @Test void signInAndConcede() throws Exception {
        String password = UUID.randomUUID().toString();
        a.setPasswordHash(encoder.encode(password));
        users.save(a);
        String login = call("/auth/login",null,Map.of("email",a.getEmail(),"password",password),200);
        String bearer = "Bearer " + mapper.readTree(login).get("access_token").asString();
        ready("TYPE");
        String room = "/rooms/"+id;
        assertThat(call(room,bearer,null,200)).contains("LIVE");
        service.turn(a,id,new RoomRequests.Turn("My first statement"));
        service.turn(b,id,new RoomRequests.Turn("My response"));
        var result = mapper.readTree(call(room+"/end",bearer,Map.of("reason","CONCEDED"),200));
        assertThat(result.get("ended_by").asString()).isEqualTo(a.getId().toString());
        dispatch.sendPending();
        dispatch.reconcile();
        assertThat(call("/me/debates",bearer,null,200)).contains("READY","CONCEDED");
        assertThat(call(room+"/feedback",bearer,null,200)).contains("READY",a.getId().toString());
    }

    @Test void privateReports() throws Exception {
        ready("TYPE");
        service.turn(a,id,new RoomRequests.Turn("First statement"));
        service.turn(b,id,new RoomRequests.Turn("Second statement"));
        service.end(a,id,new RoomRequests.End("MANUAL"));
        dispatch.sendPending();
        var path = "/rooms/"+id;
        var other = learner("other");
        call(path+"/feedback",token(other),null,403);
        assertThat(call(path+"/feedback?viewer_id="+b.getId(),token(a),null,200))
                .contains(a.getId().toString()).doesNotContain("hidden",b.getId().toString());
        assertThat(call("/debates/"+id+"/report",token(b),null,200)).contains(b.getId().toString());
        assertThat(call("/me/debates",token(b),null,200)).contains("READY",id.toString());
        assertThat(call("/me/progress",token(a),null,200)).contains(id.toString());
        assertThat(reportRows.findByRoomIdAndUserId(id, a.getId()).orElseThrow().getStatus()).isEqualTo("READY");
        assertThat(reportRows.findByRoomIdAndUserId(id, b.getId()).orElseThrow().getStatus()).isEqualTo("READY");
        feedbackUnavailable = true;
        try {
            assertThat(call(path+"/feedback",token(a),null,200)).contains("READY",a.getId().toString());
        } finally {
            feedbackUnavailable = false;
        }
        assertThat(call(path+"/transcript/export",token(a),null,200)).contains("First statement");
        call(path+"/feedback/retry",token(a),Map.of(),200);
        call(path+"/feedback/retry",token(a),Map.of(),429);
        change("DELETE","/debates/"+id,other,null,403);
        change("DELETE","/debates/"+id,a,null,204);
        assertThat(lines.existsByRoomId(id)||sessions.existsByRoomId(id)||rooms.existsById(id)).isFalse();
    }

    void finishedDebate() {
        ready("TYPE");
        service.turn(a,id,new RoomRequests.Turn("First statement"));
        service.turn(b,id,new RoomRequests.Turn("Second statement"));
        service.end(a,id,new RoomRequests.End("MANUAL"));
        dispatch.sendPending();
    }

    @AfterEach void resetAnalysis() {
        deleteMillis = 0;
        partStatus = "READY";
        parts = Map.of();
        canRetry = true;
        brokenJob = null;
        sendStatus = 202;
        retryStatus = 202;
        feedbackUnavailable = false;
    }

    @Test void debateNeverSentToAnalysisHasNoReportInsteadOfAnError() throws Exception {
        finishedDebate();
        var session = sessions.findByRoomId(id).orElseThrow();
        session.setAnalysisDispatch(null);
        sessions.save(session);
        assertThat(call("/rooms/"+id+"/feedback",token(a),null,200)).contains("UNAVAILABLE").doesNotContain("PROCESSING");
    }

    @Test void firstReaderDoesNotStopThePartnersReportFromBeingSaved() throws Exception {
        finishedDebate();
        call("/rooms/"+id+"/feedback",token(a),null,200);
        dispatch.reconcile();
        assertThat(reportRows.findByRoomIdAndUserId(id,b.getId()).orElseThrow().getStatus()).isEqualTo("READY");
        assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("READY");
    }

    @Test void retryRunsAFailedJobAgainAndReplacesAMissingOne() throws Exception {
        partStatus = "UNAVAILABLE";
        finishedDebate();
        dispatch.reconcile();
        var failed = sessions.findByRoomId(id).orElseThrow();
        assertThat(failed.getAnalysisDispatch()).isEqualTo("FAILED");
        int before = retries.get();
        call("/rooms/"+id+"/feedback/retry",token(a),Map.of(),200);
        assertThat(retries.get()).isEqualTo(before+1);
        var retried = sessions.findByRoomId(id).orElseThrow();
        assertThat(retried.getAnalysisDispatch()).isEqualTo("ACCEPTED");
        assertThat(retried.jobId()).isEqualTo(failed.jobId());

        ReflectionTestUtils.setField(retried,"retryAt",null);
        sessions.save(retried);
        retryStatus = 404;
        call("/rooms/"+id+"/feedback/retry",token(a),Map.of(),200);
        assertThat(sessions.findByRoomId(id).orElseThrow().jobId()).isNotEqualTo(failed.jobId());
    }

    /** A finished debate whose saved reports miss only the practice part. */
    void savedWithoutPractice() {
        parts = Map.of("practice","UNAVAILABLE");
        finishedDebate();
        dispatch.reconcile();
        parts = Map.of();
    }

    String part(UserEntity viewer, String name) throws Exception {
        return mapper.readTree(call("/rooms/"+id+"/feedback",token(viewer),null,200)).get(name).get("status").asString();
    }

    void retry() throws Exception { call("/rooms/"+id+"/feedback/retry",token(a),Map.of(),200); }

    @Autowired FeedbackReportStore store;

    @Test void retriedReportShowsAsBeingWrittenAndTheSavedOneIsTheFallback() throws Exception {
        savedWithoutPractice();
        retry();
        partStatus = "PROCESSING";
        assertThat(part(a,"practice")).isEqualTo("PROCESSING");
        assertThat(part(a,"summary")).isEqualTo("READY");
        feedbackUnavailable = true;
        assertThat(part(a,"practice")).isEqualTo("UNAVAILABLE");
        assertThat(part(a,"summary")).isEqualTo("READY");
    }

    @Test void aFailedRetryKeepsTheSavedReport() throws Exception {
        savedWithoutPractice();
        retry();
        partStatus = "UNAVAILABLE";
        assertThat(part(a,"summary")).isEqualTo("READY");
        dispatch.reconcile();
        assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("READY");
        assertThat(part(a,"summary")).isEqualTo("READY");
        assertThat(service.get(b,id).reportStatus()).isEqualTo("READY");
    }

    @Test void aKeptReportOffersNoRetryWhenTheJobHasNothingLeftToTry() throws Exception {
        savedWithoutPractice();
        retry();
        parts = Map.of("practice","UNAVAILABLE","evidence","UNAVAILABLE");
        canRetry = false;
        dispatch.reconcile();
        var kept = mapper.readTree(call("/rooms/"+id+"/feedback",token(a),null,200));
        assertThat(kept.get("evidence").get("status").asString()).isEqualTo("READY");
        assertThat(kept.get("can_retry").asBoolean()).isFalse();
    }

    /** What the history row and the wrap-up are told. */
    boolean offersRetry() throws Exception {
        var row = mapper.readTree(call("/me/debates",token(a),null,200)).get("debates").get(0);
        assertThat(row.get("room_id").asString()).isEqualTo(id.toString());
        assertThat(row.get("report_status").asString()).isEqualTo("UNAVAILABLE");
        boolean offered = row.get("report_can_retry").asBoolean();
        var room = mapper.readTree(call("/rooms/"+id,token(a),null,200));
        assertThat(room.get("report_can_retry").asBoolean()).isEqualTo(offered);
        assertThat(mapper.readTree(call("/rooms/"+id+"/feedback",token(a),null,200)).get("can_retry").asBoolean()).isEqualTo(offered);
        return offered;
    }

    @Test void aDebateThatCanHaveNoReportOffersNoRetry() throws Exception {
        ready("TYPE");
        service.turn(a,id,new RoomRequests.Turn("Only one person spoke"));
        service.end(a,id,new RoomRequests.End("MANUAL"));
        dispatch.sendPending();
        assertThat(session().getAnalysisDispatch()).isEqualTo("INELIGIBLE");
        assertThat(offersRetry()).isFalse();
    }

    @Test void aReportThatFailedOffersARetry() throws Exception {
        sendStatus = 422;
        finishedDebate();
        assertThat(session().getAnalysisDispatch()).isEqualTo("FAILED");
        assertThat(offersRetry()).isTrue();
        sendStatus = 202;
        retryStatus = 404;
        retry();
        dispatch.sendPending();
        partStatus = "UNAVAILABLE"; // The new run made nothing and has nothing left to try.
        canRetry = false;
        dispatch.reconcile();
        assertThat(offersRetry()).isFalse();
    }

    DebateSessionEntity session() { return sessions.findByRoomId(id).orElseThrow(); }

    /** Makes the next try due now. */
    void skipTheWait() {
        var session = session();
        ReflectionTestUtils.setField(session,"nextAttemptAt",Instant.now().minusSeconds(1));
        sessions.save(session);
    }

    @Test void theJobSaysWhoArguedForAndAgainst() {
        finishedDebate();
        var sides = mapper.readTree(sentJob).get("sides");
        assertThat(sides.size()).isEqualTo(2);
        assertThat(sides.get(a.getId().toString()).asString()).isEqualTo("FOR");
        assertThat(sides.get(b.getId().toString()).asString()).isEqualTo("AGAINST");
    }

    @Test void anAnalysisOutageOfAMinuteDoesNotLoseTheReport() {
        sendStatus = 503;
        finishedDebate();
        for (int i = 0; i < 5; i++) {
            skipTheWait();
            dispatch.sendPending();
        }
        assertThat(session().attempts()).isEqualTo(6);
        assertThat(session().getAnalysisDispatch()).isEqualTo("PENDING");
        sendStatus = 202;
        dispatch.sendPending();
        assertThat(session().getAnalysisDispatch()).isEqualTo("PENDING"); // Its next try is minutes away.
        skipTheWait();
        dispatch.sendPending();
        assertThat(session().getAnalysisDispatch()).isEqualTo("ACCEPTED");
    }

    @Test void theWaitBetweenTriesGrowsToFiveMinutesAndEndsAfterTwelve() {
        sendStatus = 503;
        finishedDebate();
        var waits = new ArrayList<Long>();
        for (int i = 0; i < 11; i++) {
            var next = (Instant) ReflectionTestUtils.getField(session(),"nextAttemptAt");
            waits.add(Math.round(java.time.Duration.between(Instant.now(),next).toMillis() / 1000.0));
            skipTheWait();
            dispatch.sendPending();
        }
        assertThat(waits).containsExactly(5L,10L,20L,40L,80L,160L,300L,300L,300L,300L,300L);
        assertThat(session().getAnalysisDispatch()).isEqualTo("FAILED");
    }

    @Test void aDebateThatAnalysisRefusesFailsAtOnce() throws Exception {
        sendStatus = 422;
        finishedDebate();
        assertThat(session().getAnalysisDispatch()).isEqualTo("FAILED");
        retryStatus = 404;
        retry();
        sendStatus = 202;
        dispatch.sendPending();
        assertThat(session().getAnalysisDispatch()).isEqualTo("ACCEPTED");
    }

    @Test void aWaitingDebateDoesNotBlockNewerOnes() {
        sendStatus = 503;
        for (int i = 0; i < 10; i++) {
            if (i > 0) start();
            finishedDebate();
        }
        sendStatus = 202;
        start();
        finishedDebate();
        assertThat(session().getAnalysisDispatch()).isEqualTo("ACCEPTED");
    }

    @Test void aBetterReportReplacesTheSavedOne() throws Exception {
        savedWithoutPractice();
        retry();
        dispatch.reconcile();
        assertThat(part(a,"practice")).isEqualTo("READY");
    }

    @Test void thePartnerKeepsTheirReportWhenAJobIsSentAgain() throws Exception {
        savedWithoutPractice();
        retryStatus = 404;
        retry();
        assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("PENDING");
        assertThat(part(b,"summary")).isEqualTo("READY");
        assertThat(part(b,"practice")).isEqualTo("PROCESSING");
        dispatch.sendPending();
        partStatus = "UNAVAILABLE";
        dispatch.reconcile();
        assertThat(part(b,"summary")).isEqualTo("READY");
        assertThat(service.get(b,id).reportStatus()).isEqualTo("READY");
    }

    @Test void aRetryAfterAnEmptyReportShowsAsBeingWritten() throws Exception {
        partStatus = "UNAVAILABLE";
        finishedDebate();
        dispatch.reconcile();
        retryStatus = 404;
        retry();
        assertThat(service.get(b,id).reportStatus()).isEqualTo("PROCESSING");
    }

    @Test void anExpiredJobCanBeSentAgain() throws Exception {
        finishedDebate();
        feedbackUnavailable = true;
        dispatch.reconcile();
        assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("EXPIRED");
        assertThat(call("/rooms/"+id+"/feedback",token(a),null,200)).contains("\"can_retry\":true");
        retryStatus = 404;
        retry();
        assertThat(sessions.findByRoomId(id).orElseThrow().getAnalysisDispatch()).isEqualTo("PENDING");
    }

    @Test void oneBrokenJobDoesNotStopTheOthers() {
        finishedDebate();
        start();
        finishedDebate();
        brokenJob = sessions.findByAnalysisDispatch("ACCEPTED").get(0).jobId();
        dispatch.reconcile();
        assertThat(sessions.findByAnalysisDispatch("ACCEPTED")).extracting(DebateSessionEntity::jobId).containsExactly(brokenJob);
        brokenJob = null;
        dispatch.reconcile();
    }

    Map<String,Object> finishedReport() {
        var body = new HashMap<String,Object>();
        for (String key : List.of("summary","language","argument","practice","evidence")) body.put(key,Map.of("status","READY"));
        return body;
    }

    @Test void aDeletedDebateGetsNoReport() {
        finishedDebate();
        var job = sessions.findByRoomId(id).orElseThrow().jobId();
        privacy.delete(id,a.getId(),false);
        assertThat(store.saveIfFinished(id,a.getId(),job,finishedReport())).isFalse();
        assertThat(reportRows.findByRoomIdAndUserId(id,a.getId())).isEmpty();
    }

    @Test void aReportFromBeforeAMarkedLineIsNotSaved() throws Exception {
        finishedDebate();
        var job = sessions.findByRoomId(id).orElseThrow().jobId();
        var line = lines.findByRoomIdOrderByAtMsAscSeqAsc(id).stream().filter(l -> l.getUserId().equals(a.getId())).findFirst().orElseThrow();
        line.setSource("SPOKEN");
        lines.save(line);
        change("PUT","/rooms/"+id+"/transcript/"+line.getId()+"/flag",a,Map.of(),200);
        assertThat(store.saveIfFinished(id,a.getId(),job,finishedReport())).isFalse();
        assertThat(reportRows.findByRoomIdAndUserId(id,a.getId())).isEmpty();
    }

    @Test void savesAtTheSameMomentGiveOneReport() throws Exception {
        finishedDebate();
        var job = sessions.findByRoomId(id).orElseThrow().jobId();
        var pool = java.util.concurrent.Executors.newFixedThreadPool(6);
        try {
            java.util.concurrent.Callable<Boolean> save = () -> store.saveIfFinished(id,a.getId(),job,finishedReport());
            for (var saved : pool.invokeAll(Collections.nCopies(6,save))) assertThat(saved.get()).isTrue();
        } finally {
            pool.shutdown();
        }
    }

    @Autowired AuthService accounts;

    @Test void builtInAccountsNeedAPasswordFromTheEnvironment() throws Exception {
        assertThat(users.existsByEmail("admin@debatespeak.org")).isFalse();
        assertThat(users.existsByEmail("learner@example.com")).isFalse();
        String password = UUID.randomUUID().toString();
        ReflectionTestUtils.setField(accounts,"seedAdminPassword",password);
        try {
            accounts.initMockData();
            call("/auth/login",null,Map.of("email","admin@debatespeak.org","password",password),200);
            assertThat(users.existsByEmail("learner@example.com")).isFalse();
        } finally {
            ReflectionTestUtils.setField(accounts,"seedAdminPassword","");
            users.findByEmailAndDeletedAtIsNull("admin@debatespeak.org").ifPresent(admin -> {
                admin.setSuspended(true);
                users.save(admin);
            });
        }
    }

    @Test void freeFlowExtensionRequiresPartnerAndCanOnlyBeRequestedOnce() throws Exception {
        ready("TYPE");
        int originalDuration = rooms.findById(id).orElseThrow().getDurationSeconds();
        String path = "/rooms/" + id + "/extension";

        var pending = mapper.readTree(call(path, token(a), Map.of("action", "REQUEST"), 200));
        assertThat(pending.path("extension").path("status").asString()).isEqualTo("PENDING");
        assertThat(pending.path("extension").path("requested_by").asString()).isEqualTo(a.getId().toString());

        call(path, token(a), Map.of("action", "ACCEPT"), 409);
        var accepted = mapper.readTree(call(path, token(b), Map.of("action", "ACCEPT"), 200));
        assertThat(accepted.path("extension").path("status").asString()).isEqualTo("ACCEPTED");
        assertThat(rooms.findById(id).orElseThrow().getDurationSeconds()).isEqualTo(originalDuration + 120);
        call(path, token(a), Map.of("action", "REQUEST"), 409);
    }

    @Test void freeFlowExtensionIsUnavailableDuringStartCountdown() throws Exception {
        ready("TYPE");
        RoomEntity room = rooms.findById(id).orElseThrow();
        room.setStartedAt(Instant.now().plusSeconds(3));
        rooms.saveAndFlush(room);

        call("/rooms/" + id + "/extension", token(a), Map.of("action", "REQUEST"), 409);
        assertThat(rooms.findById(id).orElseThrow().getExtensionStatus()).isNull();
    }

    @Test void freeFlowExtensionRejectsLateAcceptanceAndAnotherRequest() throws Exception {
        ready("TYPE");
        int originalDuration = rooms.findById(id).orElseThrow().getDurationSeconds();
        String path = "/rooms/" + id + "/extension";
        call(path, token(a), Map.of("action", "REQUEST"), 200);

        RoomEntity room = rooms.findById(id).orElseThrow();
        room.setExtensionExpiresAt(Instant.now().minusSeconds(1));
        rooms.saveAndFlush(room);

        call(path, token(b), Map.of("action", "ACCEPT"), 409);
        call(path, token(a), Map.of("action", "REQUEST"), 409);
        assertThat(rooms.findById(id).orElseThrow().getDurationSeconds()).isEqualTo(originalDuration);
    }

    @Test void decliningFreeFlowExtensionConsumesTheOneRequest() throws Exception {
        ready("TYPE");
        int originalDuration = rooms.findById(id).orElseThrow().getDurationSeconds();
        String path = "/rooms/" + id + "/extension";

        call(path, token(a), Map.of("action", "REQUEST"), 200);
        var declined = mapper.readTree(call(path, token(b), Map.of("action", "DECLINE"), 200));

        assertThat(declined.path("extension").path("status").asString()).isEqualTo("DECLINED");
        assertThat(rooms.findById(id).orElseThrow().getDurationSeconds()).isEqualTo(originalDuration);
        call(path, token(b), Map.of("action", "REQUEST"), 409);
    }

    @Test void moderation() throws Exception {
        ready("VOICE");
        var admin = learner("moderator");
        admin.setRole("ADMIN");
        users.save(admin);
        var path = "/rooms/"+id+"/reports";
        var body = Map.of("reason","OTHER","note","private");
        String result = call(path,token(a),body,200);
        assertThat(call(path,token(a),body,200)).isEqualTo(result);
        call("/admin/reports",token(b),null,403);
        String detail = "/admin/reports/"+mapper.readTree(result).get("id").asString();
        assertThat(call(detail,token(admin),null,200)).contains("private");
        var action = Map.of("action","END_DEBATE","reason","Review");
        call(detail+"/resolve",token(admin),action,200);
        call(detail+"/resolve",token(admin),action,409);
        assertThat(rooms.findById(id).orElseThrow().getEndReason()).isEqualTo("MODERATED");
        var topic = Map.of("motion","Test","category","Test","cefr_level","B1");
        call("/topics",token(a),topic,403);
        var row = mapper.readTree(call("/topics",token(admin),topic,201));
        String url = "/topics/"+row.get("id").asString();
        var patch = Map.of("version",row.get("version").asLong(),"is_active",false);
        change("PATCH",url,admin,patch,200);
        change("PATCH",url,admin,patch,409);

        String emojiMotion = "😀".repeat(150);
        String created = call("/topics",token(admin),Map.of(
                "motion",emojiMotion,"category","Technology","cefr_level","B1"),201);
        assertThat(mapper.readTree(created).get("motion").asString()).isEqualTo(emojiMotion);
        call("/topics",token(admin),Map.of(
                "motion","😀".repeat(201),"category","Technology","cefr_level","B1"),422);
    }

    @Test void audienceRequiresBothConsentsAndCanBeStopped() {
        String code = service.audience(a, id, new RoomRequests.Audience(true)).audience().code();
        assertThat(service.get(a, id).audience().consent()).containsOnlyKeys(a.getId().toString());

        UserEntity listener = learner("listener");
        var waiting = service.watch(listener, code);
        assertThat(waiting.viewer()).isEqualTo("LISTENER");
        assertThat(waiting.audience().code()).isNull();
        assertThat(waiting.audience().consent()).isEmpty();

        service.audienceConsent(a, id, new RoomRequests.AudienceConsent(true));
        service.audienceConsent(b, id, new RoomRequests.AudienceConsent(true));
        var live = service.ready(b, id, new RoomRequests.Ready(true, "VOICE"));
        assertThat(live.status()).isEqualTo("LIVE");
        assertThat(service.get(listener, id).audience().listeners())
                .extracting(RoomResponses.Listener::userId).containsExactly(listener.getId());
        assertThatThrownBy(() -> service.token(listener, id))
                .isInstanceOf(ApiException.class)
                .hasMessage("LiveKit is not configured");

        var stopped = service.audienceConsent(a, id, new RoomRequests.AudienceConsent(false));
        assertThat(stopped.audience().stoppedBy()).isEqualTo(a.getId());
        assertThat(stopped.audience().listeners()).isEmpty();
        var formerListener = service.get(listener, id);
        assertThat(formerListener.viewer()).isEqualTo("LISTENER");
        assertThat(formerListener.hasTranscript()).isFalse();
        assertThat(formerListener.reportStatus()).isNull();
        assertThat(formerListener.audience().consent()).isEmpty();
        assertThat(service.watchLookup(listener, code).state()).isEqualTo("CLOSED");
        assertThatThrownBy(() -> service.watch(listener, code))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.turns(listener, id, 0))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.token(listener, id))
                .isInstanceOf(ApiException.class);

        service.end(a, id, new RoomRequests.End("MANUAL"));
        var ended = service.get(listener, id);
        assertThat(ended.status()).isEqualTo("ENDED");
        assertThat(ended.hasTranscript()).isFalse();
        assertThat(ended.reportStatus()).isNull();
    }

    @Test void listenerTokenIsReadOnlyAndLiveKitRemovalRetriesAfterFailure() throws Exception {
        String code = service.audience(a, id, new RoomRequests.Audience(true)).audience().code();
        UserEntity listener = learner("listener");
        service.watch(listener, code);
        service.audienceConsent(a, id, new RoomRequests.AudienceConsent(true));
        service.audienceConsent(b, id, new RoomRequests.AudienceConsent(true));
        ready("VOICE");

        AtomicInteger attempts = new AtomicInteger();
        var removals = new CopyOnWriteArrayList<String>();
        HttpServer mediaServer = HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        mediaServer.createContext("/twirp/livekit.RoomService/RemoveParticipant", exchange -> {
            String authorization = exchange.getRequestHeaders().getFirst("Authorization");
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            removals.add(authorization + "\n" + body);
            var grant = mapper.readTree(Base64.getUrlDecoder().decode(authorization.split("\\.")[1])).path("video");
            int status = attempts.incrementAndGet() == 1 ? 503
                    : id.toString().equals(grant.path("room").asString()) ? 200 : 401;
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        mediaServer.start();

        String oldUrl = (String) ReflectionTestUtils.getField(service, "liveKitUrl");
        String oldKey = (String) ReflectionTestUtils.getField(service, "liveKitKey");
        String oldSecret = (String) ReflectionTestUtils.getField(service, "liveKitSecret");
        String oldAdminUrl = (String) ReflectionTestUtils.getField(service, "mediaAdminUrl");
        String mediaUrl = "http://127.0.0.1:" + mediaServer.getAddress().getPort();
        try {
            ReflectionTestUtils.setField(service, "liveKitUrl", "ws://127.0.0.1:" + mediaServer.getAddress().getPort());
            ReflectionTestUtils.setField(service, "liveKitKey", "test-key");
            ReflectionTestUtils.setField(service, "liveKitSecret", "test-secret");
            ReflectionTestUtils.setField(service, "mediaAdminUrl", mediaUrl);

            var issued = service.token(listener, id);
            String[] tokenParts = issued.token().split("\\.");
            var claims = mapper.readTree(Base64.getUrlDecoder().decode(tokenParts[1]));
            var video = claims.path("video");
            assertThat(video.path("canSubscribe").asBoolean()).isTrue();
            assertThat(video.path("canPublish").asBoolean()).isFalse();
            assertThat(video.path("canPublishData").asBoolean()).isFalse();
            assertThat(video.path("hidden").asBoolean()).isTrue();

            service.audienceConsent(a, id, new RoomRequests.AudienceConsent(false));
            within(2000, () -> attempts.get() > 0); // It starts at once, and the first call fails.
            var pending = listenerRows.findByRoomIdAndUserId(id, listener.getId()).orElseThrow();
            assertThat(pending.isActive()).isFalse();
            assertThat(pending.isMediaRemovalPending()).isTrue();

            service.reconcileAudienceRemovals();
            var removed = listenerRows.findByRoomIdAndUserId(id, listener.getId()).orElseThrow();
            assertThat(removed.isMediaRemovalPending()).isFalse();
            int removedAfter = attempts.get();
            assertThat(removedAfter).isGreaterThanOrEqualTo(2);
            service.recheckRemovedListeners(); // The old media token still works for a while.
            assertThat(attempts.get()).isGreaterThan(removedAfter);
            assertThat(removals).allSatisfy(request -> {
                assertThat(request).startsWith("Bearer ");
                assertThat(request).contains(id.toString(), listener.getId().toString());
            });
        } finally {
            ReflectionTestUtils.setField(service, "liveKitUrl", oldUrl);
            ReflectionTestUtils.setField(service, "liveKitKey", oldKey);
            ReflectionTestUtils.setField(service, "liveKitSecret", oldSecret);
            ReflectionTestUtils.setField(service, "mediaAdminUrl", oldAdminUrl);
            mediaServer.stop(0);
        }
    }

    @Test void listenerWithoutDualConsentIsRemovedWhenDebateStarts() {
        String code = service.audience(a, id, new RoomRequests.Audience(true)).audience().code();
        UserEntity listener = learner("listener");
        service.watch(listener, code);

        ready("TYPE");

        var waiting = service.get(listener, id);
        assertThat(waiting.status()).isEqualTo("LIVE");
        assertThat(waiting.viewer()).isEqualTo("LISTENER");
        assertThat(waiting.audience().listeners()).isEmpty();
        assertThat(waiting.audience().consent()).isEmpty();
        assertThatThrownBy(() -> service.turns(listener, id, 0))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.token(listener, id))
                .isInstanceOf(ApiException.class);
    }

    @Test void listenerKeepsCancelledSnapshotButCannotReadTurns() {
        String code = service.audience(a, id, new RoomRequests.Audience(true)).audience().code();
        UserEntity listener = learner("listener");
        service.watch(listener, code);

        service.cancel(a, id);

        var cancelled = service.get(listener, id);
        assertThat(cancelled.status()).isEqualTo("CANCELLED");
        assertThat(cancelled.endReason()).isEqualTo("CANCELLED");
        assertThat(cancelled.audience().listeners()).isEmpty();
        assertThatThrownBy(() -> service.turns(listener, id, 0))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.watch(listener, code))
                .isInstanceOf(ApiException.class);
    }

    @Test void audienceHasSeparateCreatorControlledCodeAndFiveListenerCap() {
        assertThatThrownBy(() -> service.audience(b, id, new RoomRequests.Audience(true)))
                .isInstanceOf(ApiException.class);
        String code = service.audience(a, id, new RoomRequests.Audience(true)).audience().code();
        assertThat(code).isNotEqualTo(rooms.findById(id).orElseThrow().getCode());

        for (int index = 0; index < 5; index++) {
            UserEntity listener = learner("listener-" + index);
            assertThat(service.watch(listener, code).code()).isNull();
        }
        UserEntity nextListener = learner("listener-next");
        assertThat(service.watchLookup(nextListener, code).state()).isEqualTo("FULL");
        assertThatThrownBy(() -> service.watch(nextListener, code))
                .isInstanceOf(ApiException.class);
    }

    @Test void openAbuseReportBlocksDebateAndAccountDeletionUntilResolved() throws Exception {
        ready("TYPE");
        service.end(a,id,new RoomRequests.End("MANUAL"));
        String report = change("POST","/rooms/"+id+"/reports",a,
                Map.of("reason","OTHER","note","pending review"),200);
        String reportId = mapper.readTree(report).get("id").asString();

        change("DELETE","/debates/"+id,b,null,409);
        String password = UUID.randomUUID().toString();
        b.setPasswordHash(encoder.encode(password));
        users.save(b);
        change("DELETE","/users/me",b,Map.of("password",password),409);
        assertThat(users.findById(b.getId()).orElseThrow().getDeletedAt()).isNull();

        a.setDeletedAt(Instant.now().minusSeconds(8L * 24 * 60 * 60));
        users.save(a);
        privacy.retention();
        assertThat(users.existsById(a.getId())).isTrue();
        assertThat(rooms.existsById(id)).isTrue();

        var admin = learner("moderator");
        admin.setRole("ADMIN");
        users.save(admin);
        change("POST","/admin/reports/"+reportId+"/resolve",admin,
                Map.of("action","DISMISS","reason","Reviewed"),200);
        change("DELETE","/debates/"+id,b,null,204);
        assertThat(rooms.existsById(id)).isFalse();
    }

    @Autowired org.springframework.security.crypto.password.PasswordEncoder encoder;

    @Test void flagsAndAccountErasure() throws Exception {
        ready("VOICE");
        var session = sessions.findByRoomId(id).orElseThrow().getId();
        String path = "/internal/rooms/" + id + "/transcript/segments";
        var data = new HashMap<String,Object>(Map.of("room_id", id, "speaker_id", a.getId(),
                "session_id", session, "seq", 1, "source", "SPOKEN", "at_ms", 200,
                "text", "a".repeat(600), "words", List.of(), "unclear", List.of(List.of(0,1))));
        String line = mapper.readTree(call(path,KEY,data,200)).get("id").asString();
        service.end(a,id,new RoomRequests.End("MANUAL"));
        String flag = "/rooms/"+id+"/transcript/"+line+"/flag";
        change("PUT",flag,b,null,403);
        assertThat(mapper.readTree(change("PUT",flag,a,null,200)).get("flagged").asBoolean()).isTrue();
        var job = sessions.findByRoomId(id).orElseThrow().jobId();
        change("PUT",flag,a,null,200);
        assertThat(sessions.findByRoomId(id).orElseThrow().jobId()).isEqualTo(job);
        change("DELETE",flag,a,null,200);
        String password = UUID.randomUUID().toString();
        a.setPasswordHash(encoder.encode(password));
        users.save(a);
        var admin = learner("Moderator");
        admin.setRole("ADMIN");
        users.save(admin);
        String requests = "/admin/deletion-requests";
        change("DELETE",requests+"/"+a.getId(),admin,null,409);
        change("DELETE","/users/me",a,Map.of("password",password),202);
        assertThat(rooms.existsById(id)||lines.existsByRoomId(id)).isFalse();
        assertThat(call(requests,token(admin),null,200)).contains(a.getId().toString());
        change("DELETE",requests+"/"+a.getId(),admin,null,204);
        assertThat(users.existsById(a.getId())).isFalse();
    }
}
