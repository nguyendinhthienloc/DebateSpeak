package org.debatespeak.authify.entity;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name="pending_remote_erasure")
public class PurgeEntity {
    @Id private UUID id;
    private String kind;
    protected PurgeEntity() {}
    public PurgeEntity(UUID id, String kind) { this.id = id; this.kind = kind; }
    public UUID getId() { return id; }
    public String getKind() { return kind; }
}
