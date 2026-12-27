package org.debatespeak.authify.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.debatespeak.authify.entity.RoomListenerEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface RoomListenerRepository extends JpaRepository<RoomListenerEntity, UUID> {
    Optional<RoomListenerEntity> findByRoomIdAndUserId(UUID roomId, UUID userId);
    List<RoomListenerEntity> findByRoomIdAndActiveTrueOrderByJoinedAtAsc(UUID roomId);
    List<RoomListenerEntity> findByMediaRemovalPendingTrue();
    List<RoomListenerEntity> findByActiveFalseAndMediaRemovalPendingFalseAndRemovedAtAfter(Instant since);
    /** Changes this one column: the row may have changed while LiveKit was called. */
    @Modifying @Transactional
    @Query("update RoomListenerEntity l set l.mediaRemovalPending=false where l.id=:id")
    void mediaRemoved(@Param("id") UUID id);
    long countByRoomIdAndActiveTrue(UUID roomId);
    void deleteByRoomId(UUID roomId);
    void deleteByUserId(UUID userId);
}
