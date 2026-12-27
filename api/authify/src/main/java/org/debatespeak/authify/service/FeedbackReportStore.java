package org.debatespeak.authify.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.debatespeak.authify.entity.FeedbackReportEntity;
import org.debatespeak.authify.repository.FeedbackReportRepository;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
public class FeedbackReportStore {
    private static final List<String> PARTS = List.of("summary", "language", "argument", "evidence", "practice");

    private final FeedbackReportRepository reports;
    private final ObjectMapper json;

    public FeedbackReportStore(FeedbackReportRepository reports, ObjectMapper json) {
        this.reports = reports;
        this.json = json;
    }

    public Optional<Map<String, Object>> read(UUID roomId, UUID userId, UUID jobId) {
        return reports.findByRoomIdAndUserId(roomId, userId)
                .filter(report -> jobId.equals(report.getJobId()))
                .map(report -> json.readValue(report.getBody(), Map.class));
    }

    public boolean saveIfFinished(UUID roomId, UUID userId, UUID jobId, Map<String, Object> body) {
        boolean ready = false;
        for (String part : PARTS) {
            Object value = body.get(part);
            if (!(value instanceof Map<?, ?> data)) return false;
            Object status = data.get("status");
            if ("PROCESSING".equals(status)) return false;
            ready |= "READY".equals(status);
        }

        FeedbackReportEntity report = reports.findByRoomIdAndUserId(roomId, userId)
                .orElseGet(() -> {
                    FeedbackReportEntity created = new FeedbackReportEntity();
                    created.setId(UUID.randomUUID());
                    created.setRoomId(roomId);
                    created.setUserId(userId);
                    return created;
                });
        report.setJobId(jobId);
        report.setStatus(ready ? "READY" : "UNAVAILABLE");
        report.setBody(json.writeValueAsString(body));
        report.setCreatedAt(Instant.now());
        reports.save(report);
        return ready;
    }

    public String status(UUID roomId, UUID userId, UUID jobId, String dispatch) {
        Optional<String> saved = reports.findByRoomIdAndUserId(roomId, userId)
                .filter(report -> jobId.equals(report.getJobId()))
                .map(report -> report.getStatus() == null
                        ? FeedbackReportStore.status(json.readValue(report.getBody(), Map.class))
                        : report.getStatus());
        if (saved.isPresent()) return saved.get();
        return switch (dispatch == null ? "" : dispatch) {
            case "PENDING", "ACCEPTED" -> "PROCESSING";
            case "READY", "FAILED", "PARTIAL", "EXPIRED", "INELIGIBLE" -> "UNAVAILABLE";
            default -> "UNAVAILABLE";
        };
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
