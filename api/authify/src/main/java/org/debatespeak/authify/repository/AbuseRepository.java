package org.debatespeak.authify.repository;

import java.util.*;
import org.debatespeak.authify.entity.AbuseEntity;
import org.springframework.data.jpa.repository.*;
import jakarta.persistence.LockModeType;

public interface AbuseRepository extends JpaRepository<AbuseEntity,UUID> {
    @Query("select a.roomId from AbuseEntity a where a.id=?1")
    Optional<UUID> roomOf(UUID id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<AbuseEntity> findLockedById(UUID id);
    @Query("select a from AbuseEntity a join RoomEntity r on r.id=a.roomId where a.action is null order by case when r.status='LIVE' then 0 else 1 end, a.createdAt")
    List<AbuseEntity> queue(org.springframework.data.domain.Pageable page);
    Optional<AbuseEntity> findByRoomIdAndReporterAndActionIsNull(UUID roomId, UUID reporter);
    boolean existsByRoomIdAndActionIsNull(UUID roomId);
    boolean existsByReporterAndActionIsNull(UUID reporter);
    boolean existsByReportedAndActionIsNull(UUID reported);
    void deleteByRoomId(UUID roomId);
}
