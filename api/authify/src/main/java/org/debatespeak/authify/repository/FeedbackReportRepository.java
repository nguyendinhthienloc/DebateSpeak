package org.debatespeak.authify.repository;

import java.util.Optional;
import java.util.UUID;
import org.debatespeak.authify.entity.FeedbackReportEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeedbackReportRepository extends JpaRepository<FeedbackReportEntity, UUID> {
    Optional<FeedbackReportEntity> findByRoomIdAndUserId(UUID roomId, UUID userId);
    void deleteByRoomId(UUID roomId);
    void deleteByUserId(UUID userId);
}
