package org.debatespeak.authify.repository;

import jakarta.persistence.LockModeType;
import org.debatespeak.authify.entity.AuthSessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AuthSessionRepository extends JpaRepository<AuthSessionEntity, UUID> {
    void deleteByUserId(UUID user);
    List<AuthSessionEntity> findByUserIdAndRevokedFalseAndExpiresAtAfterOrderByCreatedAtDesc(UUID userId, Instant now);
    List<AuthSessionEntity> findByUserIdAndRevokedFalse(UUID userId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from AuthSessionEntity s where s.familyId = :familyId")
    Optional<AuthSessionEntity> findLockedByFamilyId(@Param("familyId") UUID familyId);
}