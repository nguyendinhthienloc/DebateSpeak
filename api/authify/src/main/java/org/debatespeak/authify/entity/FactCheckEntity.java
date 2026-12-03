package org.debatespeak.authify.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** One stored FG-08 result per room. Claims are kept as a JSON array: they are only read and written whole. */
@Entity
@Table(name = "fact_checks")
public class FactCheckEntity {
    @Id private UUID id;
    @Column(name = "room_id", nullable = false, unique = true) private UUID roomId;
    @Column(nullable = false, length = 8) private String mode;
    @Column(name = "checked_at", nullable = false) private Instant checkedAt;
    @Column(name = "claims_json", nullable = false, columnDefinition = "text") private String claimsJson;
    public FactCheckEntity() { }
    public UUID getId(){return id;} public void setId(UUID v){id=v;} public UUID getRoomId(){return roomId;} public void setRoomId(UUID v){roomId=v;}
    public String getMode(){return mode;} public void setMode(String v){mode=v;} public Instant getCheckedAt(){return checkedAt;} public void setCheckedAt(Instant v){checkedAt=v;}
    public String getClaimsJson(){return claimsJson;} public void setClaimsJson(String v){claimsJson=v;}
}
