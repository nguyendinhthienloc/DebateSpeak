package org.debatespeak.authify.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.debatespeak.authify.entity.FeedbackReportEntity;
import org.debatespeak.authify.repository.DebateSessionRepository;
import org.debatespeak.authify.repository.FeedbackReportRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
public class FeedbackReportStore {
    static final List<String> PARTS = List.of("summary", "language", "argument", "evidence", "practice");

    private final FeedbackReportRepository reports;
    private final DebateSessionRepository sessions;
    private final ObjectMapper json;

    public FeedbackReportStore(FeedbackReportRepository reports, DebateSessionRepository sessions, ObjectMapper json) {
        this.reports = reports;
        this.sessions = sessions;
        this.json = json;
    }

    public Optional<Map<String, Object>> read(UUID roomId, UUID userId) {
        return reports.findByRoomIdAndUserId(roomId, userId)
                .map(report -> json.readValue(report.getBody(), Map.class));
    }

    static boolean isReady(Map<?, ?> body, String part) {
        return body.get(part) instanceof Map<?, ?> data && "READY".equals(data.get("status"));
    }

    private static long readyParts(Map<?, ?> body) {
        return PARTS.stream().filter(part -> isReady(body, part)).count();
    }

    /**
     * Saves a finished report of the session's current job, unless the saved one has more ready parts.
     * True when the report that is saved now has a ready part.
     */
    @Transactional
    public boolean saveIfFinished(UUID roomId, UUID userId, UUID jobId, Map<String, Object> body) {
        for (String part : PARTS) {
            if (!(body.get(part) instanceof Map<?, ?> data) || "PROCESSING".equals(data.get("status"))) return false;
        }
        // The lock keeps a deletion, a marked line and a second save out until this one is done.
        var session = sessions.findLockedByRoomId(roomId);
        if (session.isEmpty() || !jobId.equals(session.get().jobId())) return false;
        long ready = readyParts(body);
        var existing = reports.findByRoomIdAndUserId(roomId, userId);
        if (existing.isPresent()) {
            Map<String, Object> saved = json.readValue(existing.get().getBody(), Map.class);
            if (readyParts(saved) > ready) {
                if (!Boolean.TRUE.equals(body.get("can_retry"))) { // Nothing is left to try, so do not offer it.
                    saved.put("can_retry", false);
                    existing.get().setBody(json.writeValueAsString(saved));
                    reports.save(existing.get());
                }
                return true;
            }
        }

        FeedbackReportEntity report = existing.orElseGet(() -> {
            FeedbackReportEntity created = new FeedbackReportEntity();
            created.setId(UUID.randomUUID());
            created.setRoomId(roomId);
            created.setUserId(userId);
            return created;
        });
        report.setJobId(jobId);
        report.setStatus(ready > 0 ? "READY" : "UNAVAILABLE");
        report.setBody(json.writeValueAsString(body));
        report.setCreatedAt(Instant.now());
        reports.save(report);
        return ready > 0;
    }

    public String status(UUID roomId, UUID userId, String dispatch) {
        boolean ready = reports.findByRoomIdAndUserId(roomId, userId)
                .map(report -> report.getStatus() == null
                        ? FeedbackReportStore.status(json.readValue(report.getBody(), Map.class))
                        : report.getStatus())
                .filter("READY"::equals).isPresent();
        if (ready) return "READY";
        return "PENDING".equals(dispatch) || "ACCEPTED".equals(dispatch) ? "PROCESSING" : "UNAVAILABLE";
    }

    /** Whether the learner can ask for this report again. It is the same answer as `can_retry` on the report page. */
    public boolean canRetry(UUID roomId, UUID userId, String dispatch) {
        if ("PENDING".equals(dispatch) || "ACCEPTED".equals(dispatch)) return false;
        return read(roomId, userId).map(saved -> Boolean.TRUE.equals(saved.get("can_retry")))
                .orElse("FAILED".equals(dispatch) || "PARTIAL".equals(dispatch) || "EXPIRED".equals(dispatch));
    }

    public static String status(Map<String, Object> body) {
        boolean ready = false;
        for (String part : PARTS) {
            Object value = body.get(part);
            if (!(value instanceof Map<?, ?> data)) return "UNAVAILABLE";
            Object state = data.get("status");
            if ("PROCESSING".equals(state)) return "PROCESSING";
            ready |= "READY".equals(state);
        }
        return ready ? "READY" : "UNAVAILABLE";
    }

    public void deleteByRoomId(UUID roomId) {
        reports.deleteByRoomId(roomId);
    }

    public void deleteByUserId(UUID userId) {
        reports.deleteByUserId(userId);
    }
}
