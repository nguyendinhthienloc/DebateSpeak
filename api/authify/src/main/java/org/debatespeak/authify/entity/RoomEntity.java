package org.debatespeak.authify.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "debate_rooms", indexes = @Index(name = "idx_room_code", columnList = "code", unique = true))
public class RoomEntity {
    @Id private UUID id;
    @Column(unique = true, length = 8) private String code;
    @Column(nullable = false, length = 16) private String status;
    @Column(name = "topic_id", nullable = false) private String topicId;
    @Column(nullable = false, length = 16) private String format;
    @Column(name = "duration_seconds", nullable = false) private int durationSeconds;
    @Column(name = "creator_id", nullable = false) private UUID creatorId;
    @Column(name = "creator_side", nullable = false, length = 10) private String creatorSide;
    @Column(name = "expires_at", nullable = false) private Instant expiresAt;
    @Column(name = "started_at") private Instant startedAt;
    @Column(name = "ended_at") private Instant endedAt;
    @Column(name = "end_reason", length = 16) private String endReason;
    @Column(name = "ended_by") private UUID endedBy;
    @Column(name="original_motion", length=500) private String originalMotion;
    @Column(name="extension_requested_by") private UUID extensionRequestedBy;
    @Column(name="extension_status", length=16) private String extensionStatus;
    @Column(name="extension_expires_at") private Instant extensionExpiresAt;
    @Column(name="audience_allowed") private Boolean audienceAllowed;
    @Column(name="audience_code", unique=true, length=8) private String audienceCode;
    @Column(name="audience_stopped_by") private UUID audienceStoppedBy;
    public void setOriginalMotion(String text) { originalMotion = text; }
    public String getOriginalMotion() { return originalMotion; }
    public UUID getExtensionRequestedBy() { return extensionRequestedBy; }
    public void setExtensionRequestedBy(UUID userId) { extensionRequestedBy = userId; }
    public String getExtensionStatus() { return extensionStatus; }
    public void setExtensionStatus(String status) { extensionStatus = status; }
    public Instant getExtensionExpiresAt() { return extensionExpiresAt; }
    public void setExtensionExpiresAt(Instant expiresAt) { extensionExpiresAt = expiresAt; }
    public boolean isAudienceAllowed() { return Boolean.TRUE.equals(audienceAllowed); }
    public void setAudienceAllowed(boolean allowed) { audienceAllowed = allowed; }
    public String getAudienceCode() { return audienceCode; }
    public void setAudienceCode(String code) { audienceCode = code; }
    public UUID getAudienceStoppedBy() { return audienceStoppedBy; }
    public void setAudienceStoppedBy(UUID userId) { audienceStoppedBy = userId; }
    public RoomEntity() { }
    public UUID getId(){return id;} public void setId(UUID v){id=v;} public String getCode(){return code;} public void setCode(String v){code=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;} public String getTopicId(){return topicId;} public void setTopicId(String v){topicId=v;}
    public String getFormat(){return format;} public void setFormat(String v){format=v;} public int getDurationSeconds(){return durationSeconds;} public void setDurationSeconds(int v){durationSeconds=v;}
    public UUID getCreatorId(){return creatorId;} public void setCreatorId(UUID v){creatorId=v;} public String getCreatorSide(){return creatorSide;} public void setCreatorSide(String v){creatorSide=v;}
    public Instant getExpiresAt(){return expiresAt;} public void setExpiresAt(Instant v){expiresAt=v;} public Instant getStartedAt(){return startedAt;} public void setStartedAt(Instant v){startedAt=v;}
    public Instant getEndedAt(){return endedAt;} public void setEndedAt(Instant v){endedAt=v;} public String getEndReason(){return endReason;} public void setEndReason(String v){endReason=v;}
    public UUID getEndedBy(){return endedBy;} public void setEndedBy(UUID v){endedBy=v;}
}
