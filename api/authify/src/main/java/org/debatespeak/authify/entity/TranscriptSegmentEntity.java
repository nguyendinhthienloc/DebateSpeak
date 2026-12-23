package org.debatespeak.authify.entity;
import jakarta.persistence.*;
import java.util.UUID;
@Entity @Table(name="transcript_segments", uniqueConstraints={
    @UniqueConstraint(columnNames={"room_id","seq"}),
    @UniqueConstraint(name="uq_speech_seq",columnNames={"session_id","user_id","speaker_seq"})
})
public class TranscriptSegmentEntity {
    @Id private UUID id;
    @Column(name="room_id", nullable=false) private UUID roomId;
    @Column(name="user_id", nullable=false) private UUID userId;
    @Column(nullable=false) private long seq;
    @Column(nullable=false, columnDefinition="text") private String text;
    @Column(nullable=false, length=16) private String source;
    @Column(name="at_ms", nullable=false) private long atMs;
    @Column(name="session_id") private UUID sessionId;
    @Column(name="speaker_seq") private Long speakerSeq;
    @Column(columnDefinition="text") private String words;
    @Column(columnDefinition="text") private String unclear;

    public void speech(UUID sessionId, long speakerSeq, String words, String unclear) {
        this.sessionId = sessionId;
        this.speakerSeq = speakerSeq;
        this.words = words;
        this.unclear = unclear;
    }
    private Boolean flagged;
    public boolean isFlagged() { return Boolean.TRUE.equals(flagged); }
    public void setFlagged(boolean value) { flagged = value; }
    public Long getSpeakerSeq() { return speakerSeq; }
    public String getWords() { return words; }
    public String getUnclear() { return unclear; }
    public TranscriptSegmentEntity(){}
    public UUID getId(){return id;}
    public void setId(UUID v){id=v;}
    public UUID getRoomId(){return roomId;}
    public void setRoomId(UUID v){roomId=v;}
    public UUID getUserId(){return userId;}
    public void setUserId(UUID v){userId=v;}
    public long getSeq(){return seq;}
    public void setSeq(long v){seq=v;}
    public String getText(){return text;}
    public void setText(String v){text=v;}
    public String getSource(){return source;}
    public void setSource(String v){source=v;}
    public long getAtMs(){return atMs;}
    public void setAtMs(long v){atMs=v;} }
