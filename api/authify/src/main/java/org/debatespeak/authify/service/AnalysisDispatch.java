package org.debatespeak.authify.service;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.debatespeak.authify.entity.DebateSessionEntity;
import org.debatespeak.authify.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Limit;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/** Durable session outbox. The private analysis API owns Redis and ARQ. */
@Service
@EnableScheduling
public class AnalysisDispatch {
    private final DebateSessionRepository sessions;
    private final RoomRepository rooms;
    private final RoomParticipantRepository participants;
    private final TopicRepository topics;
    private final TranscriptSegmentRepository lines;
    private final UserRepository users;
    private final FeedbackReportStore feedbackReports;
    private final ObjectMapper json;
    private final String base;
    private final String token;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(2)).build();

    public AnalysisDispatch(DebateSessionRepository sessions, RoomRepository rooms,
            RoomParticipantRepository participants, TopicRepository topics,
            TranscriptSegmentRepository lines, UserRepository users, FeedbackReportStore feedbackReports, ObjectMapper json,
            @Value("${app.analysis-url:}") String base, @Value("${app.analysis-token:}") String token) {
        this.sessions = sessions;
        this.rooms = rooms;
        this.participants = participants;
        this.topics = topics;
        this.lines = lines;
        this.users = users;
        this.feedbackReports = feedbackReports;
        this.json = json;
        this.base = base.trim().replaceAll("/+$", "");
        this.token = token.trim();
    }

    private Optional<String> snapshot(DebateSessionEntity session) {
        var id = session.getRoomId();
        var room = rooms.findById(id).orElseThrow();
        var seats = participants.findByRoomIdOrderByCreatorDesc(id);
        if (!"ENDED".equals(room.getStatus()) || "MODERATED".equals(room.getEndReason()) || seats.size() != 2) return Optional.empty();
        var levels = new LinkedHashMap<UUID,String>();
        var consent = new LinkedHashMap<UUID,Boolean>();
        var sides = new LinkedHashMap<UUID,String>();
        for (var seat : seats) {
            var user = users.findById(seat.getUserId());
            if (!seat.isReady() || user.isEmpty() || user.get().isSuspended() || user.get().getDeletedAt() != null) return Optional.empty();
            levels.put(seat.getUserId(), user.get().getCefrLevel());
            consent.put(seat.getUserId(), true);
            if (seat.getSide() != null) sides.put(seat.getUserId(), seat.getSide());
        }
        var evidence = new ArrayList<Map<String,Object>>();
        var speakers = new HashSet<UUID>();
        var spans = new LinkedHashMap<UUID,Object>();
        for (var line : lines.findByRoomIdOrderByAtMsAscSeqAsc(id)) {
            if (line.isFlagged()) continue;
            speakers.add(line.getUserId());
            evidence.add(Map.of("segment_id", line.getId(), "speaker_id", line.getUserId(),
                    "debate_id", id, "text", line.getText(), "is_final", true));
            if (line.getUnclear() != null) spans.put(line.getId(), json.readTree(line.getUnclear()));
        }
        if (speakers.size() != 2 || !speakers.equals(levels.keySet())) return Optional.empty();
        return Optional.of(json.writeValueAsString(Map.of("debate_id", id,
                "motion", room.getOriginalMotion() == null ? topics.findById(room.getTopicId()).orElseThrow().getMotion() : room.getOriginalMotion(),
                "participants", levels.keySet(), "consent", consent, "cefr_levels", levels, "sides", sides,
                "segments", evidence, "unclear_spans", spans)));
    }

    @org.springframework.beans.factory.annotation.Autowired PrivateAnalysis remote;

    // Keep history current even if both browsers leave the wrap-up screen.
    @Scheduled(fixedDelay=15000, initialDelay=15000)
    public void reconcile() {
        if (!remote.enabled()) return;
        var running = new ArrayList<>(sessions.findByAnalysisDispatch("ACCEPTED"));
        Collections.shuffle(running); // Jobs that keep failing must not always come first.
        int failures = 0;
        for (var session : running) {
            var seats = participants.findByRoomIdOrderByCreatorDesc(session.getRoomId());
            if (seats.size()!=2) continue;
            try {
                boolean missing = false;
                boolean processing = false;
                boolean ready = false;
                for (var seat : seats) {
                    var data = remote.feedback(session.jobId(),seat.getUserId());
                    if (data.isEmpty()) {
                        missing = true;
                        continue;
                    }
                    boolean reportReady = feedbackReports.saveIfFinished(
                            session.getRoomId(), seat.getUserId(), session.jobId(), data);
                    ready |= reportReady;
                    processing |= "PROCESSING".equals(FeedbackReportStore.status(data));
                }
                if (missing && !ready) {
                    sessions.finish(session.getId(),session.jobId(),"EXPIRED");
                } else if (!processing && ready) {
                    sessions.finish(session.getId(),session.jobId(),"READY");
                } else if (!processing) {
                    sessions.finish(session.getId(),session.jobId(),"FAILED");
                }
                failures = 0;
            } catch (RuntimeException failure) {
                if (++failures == 3) return; // The service itself is probably down.
            }
        }
    }

    /** The last spoken lines are still being saved just after the end. */
    private boolean waitsForSpeech(DebateSessionEntity session) {
        var room = rooms.findById(session.getRoomId()).orElseThrow();
        return room.getEndedAt() != null && room.getEndedAt().plusSeconds(10).isAfter(Instant.now())
                && participants.findByRoomIdOrderByCreatorDesc(room.getId()).stream().allMatch(p -> "VOICE".equals(p.getInput()));
    }

    @Scheduled(fixedDelay=5000, initialDelay=5000)
    public void sendPending() {
        if (base.isBlank() || token.isBlank()) return;
        for (var session : sessions.findDue(Instant.now(), Limit.of(10))) {
            try {
                if (waitsForSpeech(session)) continue;
                var body = snapshot(session);
                if (body.isEmpty()) {
                    session.setAnalysisDispatch("INELIGIBLE");
                } else {
                    var request = HttpRequest.newBuilder(URI.create(base + "/internal/analysis/" + session.jobId()))
                            .timeout(Duration.ofSeconds(5))
                            .header("Authorization", "Bearer " + token)
                            .header("Content-Type", "application/json")
                            .PUT(HttpRequest.BodyPublishers.ofString(body.get())).build();
                    int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
                    if (status == 202) session.setAnalysisDispatch("ACCEPTED");
                    else if (status == 409 || status == 422) session.setAnalysisDispatch("FAILED"); // Asking again cannot help.
                    else session.scheduleNextAttempt(Instant.now());
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return;
            } catch (java.io.IOException | RuntimeException failure) {
                session.scheduleNextAttempt(Instant.now());
            }
            sessions.updateDispatch(session.getId(), session.jobId(), session.getAnalysisDispatch(),
                    session.attempts(), session.nextAttemptAt());
        }
    }
}
