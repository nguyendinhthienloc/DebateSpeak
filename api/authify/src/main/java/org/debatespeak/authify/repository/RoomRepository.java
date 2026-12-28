package org.debatespeak.authify.repository;
import jakarta.persistence.LockModeType;
import org.debatespeak.authify.entity.RoomEntity;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;
public interface RoomRepository extends JpaRepository<RoomEntity, UUID> {
  @Query("select r from RoomEntity r where r.status='ENDED' and exists (select p.id from RoomParticipantEntity p where p.roomId=r.id and p.userId=:user) order by r.endedAt desc, r.id")
  org.springframework.data.domain.Slice<RoomEntity> history(@Param("user") UUID user, org.springframework.data.domain.Pageable page);
  @Query("select r from RoomEntity r join FeedbackReportEntity f on f.roomId=r.id where f.userId=:user and f.status='READY' order by r.endedAt desc, r.id")
  List<RoomEntity> ready(@Param("user") UUID user, org.springframework.data.domain.Pageable page);
  List<RoomEntity> findByTopicId(String topicId);
  List<RoomEntity> findByStatus(String status);
  List<RoomEntity> findByStatusIn(Collection<String> statuses);
  @Query("select r.id from RoomEntity r where r.status='LIVE' and exists (select p.id from RoomParticipantEntity p where p.roomId=r.id and p.userId=:user) order by r.id")
  List<UUID> liveRoomsOf(@Param("user") UUID user);
  List<RoomEntity> findByStatusAndEndedAtAfter(String status, java.time.Instant after);
  Optional<RoomEntity> findByCode(String code);
  Optional<RoomEntity> findByAudienceCode(String code);
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from RoomEntity r where r.id=:id") Optional<RoomEntity> findLockedById(@Param("id") UUID id);
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from RoomEntity r where r.code=:code") Optional<RoomEntity> findLockedByCode(@Param("code") String code);
  @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select r from RoomEntity r where r.audienceCode=:code") Optional<RoomEntity> findLockedByAudienceCode(@Param("code") String code);
}
