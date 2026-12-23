package org.debatespeak.authify.repository;
import org.debatespeak.authify.entity.TranscriptSegmentEntity;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface TranscriptSegmentRepository extends JpaRepository<TranscriptSegmentEntity, UUID> {
    void deleteByRoomId(UUID roomId);
    boolean existsByRoomId(UUID roomId);
    List<TranscriptSegmentEntity> findByRoomIdAndSourceAndSeqGreaterThanOrderBySeqAsc(UUID roomId, String source, long seq);
    List<TranscriptSegmentEntity> findByRoomIdOrderByAtMsAscSeqAsc(UUID roomId);
    Optional<TranscriptSegmentEntity> findBySessionIdAndUserIdAndSpeakerSeq(UUID sessionId, UUID userId, Long speakerSeq);
    @Query("select coalesce(max(t.speakerSeq), 0) from TranscriptSegmentEntity t where t.sessionId=:session and t.userId=:speaker")
    long lastSpeech(@Param("session") UUID session, @Param("speaker") UUID speaker);
     @Query("select coalesce(max(t.seq), 0) from TranscriptSegmentEntity t where t.roomId=:roomId") long maxSeq(@Param("roomId") UUID roomId); }
