package org.debatespeak.authify.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
@Entity @Table(name="debate_sessions", uniqueConstraints=@UniqueConstraint(columnNames="room_id"))
public class DebateSessionEntity { @Id private UUID id; @Column(name="room_id", nullable=false) private UUID roomId; @Column(name="created_at", nullable=false) private Instant createdAt;
    @Column(name="analysis_dispatch", length=16) private String analysisDispatch;
    @Column(name="dispatch_attempts") private Integer attempts;
    public Integer attempts() { return attempts; }
    @Column(name="next_attempt_at") private Instant nextAttemptAt;
    public Instant nextAttemptAt() { return nextAttemptAt; }
    /** Waits 5 s after the first failed try, then twice as long each time, up to 5 minutes. Gives up after 12 tries. */
    public void scheduleNextAttempt(Instant now) {
        attempts = attempts == null ? 1 : attempts + 1;
        nextAttemptAt = now.plusSeconds(Math.min(5L << (attempts - 1), 300));
        if (attempts >= 12) analysisDispatch = "FAILED";
    }
    private UUID analysisJob;
    private Instant retryAt;
    public UUID jobId() { return analysisJob == null ? id : analysisJob; }
    public void invalidate(boolean enabled) {
        analysisJob = UUID.randomUUID();
        analysisDispatch = enabled ? "PENDING" : null;
        attempts = 0;
        nextAttemptAt = null;
    }
    public boolean allowRetry(Instant now) {
        if (retryAt != null && now.isBefore(retryAt.plusSeconds(30))) return false;
        retryAt = now;
        return true;
    }
    public String reportStatus() {
        if (analysisDispatch == null) return "UNAVAILABLE";
        return switch (analysisDispatch) {
            case "PENDING", "ACCEPTED" -> "PROCESSING";
            case "READY" -> "READY";
            default -> "UNAVAILABLE";
        };
    }
    public String getAnalysisDispatch() { return analysisDispatch; }
    public void setAnalysisDispatch(String value) { analysisDispatch = value; }

    public DebateSessionEntity(){} public UUID getId(){return id;} public void setId(UUID v){id=v;} public UUID getRoomId(){return roomId;} public void setRoomId(UUID v){roomId=v;} public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;} }
