package org.debatespeak.authify.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name="abuse_reports")
public class AbuseEntity {
    @Id public UUID id;
    public UUID roomId;
    public UUID reporter;
    public UUID reported;
    public Instant createdAt;
    public long lastSeq;
    public String reason;
    @Column(length=1000) public String note;
    public UUID moderator;
    public Instant decidedAt;
    public String action;
    @Column(length=500) public String decision;
}
