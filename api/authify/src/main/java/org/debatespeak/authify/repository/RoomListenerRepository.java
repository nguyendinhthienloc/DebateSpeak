package org.debatespeak.authify.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.debatespeak.authify.entity.RoomListenerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoomListenerRepository extends JpaRepository<RoomListenerEntity, UUID> {
    Optional<RoomListenerEntity> findByRoomIdAndUserId(UUID roomId, UUID userId);
    List<RoomListenerEntity> findByRoomIdAndActiveTrueOrderByJoinedAtAsc(UUID roomId);
    List<RoomListenerEntity> findByMediaRemovalPendingTrue();
    long countByRoomIdAndActiveTrue(UUID roomId);
    void deleteByRoomId(UUID roomId);
    void deleteByUserId(UUID userId);
}
