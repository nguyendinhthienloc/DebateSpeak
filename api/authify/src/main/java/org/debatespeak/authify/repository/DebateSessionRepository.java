package org.debatespeak.authify.repository;
import org.debatespeak.authify.entity.DebateSessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface DebateSessionRepository extends JpaRepository<DebateSessionEntity, UUID> {
    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("update DebateSessionEntity s set s.analysisDispatch=?3, s.attempts=?4, s.nextAttemptAt=?5 where s.id=?1 and coalesce(s.analysisJob,s.id)=?2 and s.analysisDispatch='PENDING'")
    int updateDispatch(UUID id, UUID job, String status, Integer attempts, java.time.Instant nextAttemptAt);

    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("update DebateSessionEntity s set s.analysisDispatch=?3 where s.id=?1 and coalesce(s.analysisJob,s.id)=?2 and s.analysisDispatch='ACCEPTED'")
    int finish(UUID id, UUID job, String status);

    java.util.List<DebateSessionEntity> findByAnalysisDispatch(String status);
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    java.util.Optional<DebateSessionEntity> findLockedByRoomId(UUID roomId);
    @org.springframework.data.jpa.repository.Query("select s from DebateSessionEntity s where s.analysisDispatch='PENDING' and (s.nextAttemptAt is null or s.nextAttemptAt<=?1) order by s.createdAt")
    java.util.List<DebateSessionEntity> findDue(java.time.Instant now, org.springframework.data.domain.Limit limit);
    boolean existsByRoomId(UUID roomId); java.util.Optional<DebateSessionEntity> findByRoomId(UUID roomId); }
